const express = require('express');
const { z } = require('zod');
const { query } = require('../db/pool');
const { authRequired, requireRole } = require('../middleware/auth');
const { ApiError, asyncHandler } = require('../utils/errors');

const router = express.Router();
router.use(authRequired);

router.get('/bookmarks', asyncHandler(async (req, res) => {
  const rows = await query(
    `SELECT p.id, p.name, p.property_type, p.city, p.region, p.rating_average, p.rating_count,
            (SELECT pi.image_url FROM property_images pi WHERE pi.property_id = p.id ORDER BY pi.is_cover DESC, pi.sort_order LIMIT 1) AS cover_image
       FROM bookmarks b JOIN properties p ON p.id = b.property_id
      WHERE b.user_id = $1 AND p.status = 'published' ORDER BY b.created_at DESC`,
    [req.user.id],
  );
  res.json({ success: true, bookmarks: rows.rows });
}));

router.post('/bookmarks/:propertyId', requireRole('guest'), asyncHandler(async (req, res) => {
  const property = await query("SELECT id FROM properties WHERE id = $1 AND status = 'published'", [req.params.propertyId]);
  if (!property.rowCount) throw new ApiError(404, 'Property not found.', 'PROPERTY_NOT_FOUND');
  await query('INSERT INTO bookmarks (user_id, property_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [req.user.id, req.params.propertyId]);
  res.status(201).json({ success: true, saved: true });
}));

router.delete('/bookmarks/:propertyId', asyncHandler(async (req, res) => {
  await query('DELETE FROM bookmarks WHERE user_id = $1 AND property_id = $2', [req.user.id, req.params.propertyId]);
  res.json({ success: true, saved: false });
}));

router.get('/notifications', asyncHandler(async (req, res) => {
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));
  const rows = await query('SELECT * FROM notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT $2', [req.user.id, limit]);
  const count = await query('SELECT count(*)::int AS unread FROM notifications WHERE user_id = $1 AND read_at IS NULL', [req.user.id]);
  res.json({ success: true, notifications: rows.rows, unreadCount: count.rows[0].unread });
}));

router.patch('/notifications/read-all', asyncHandler(async (req, res) => {
  await query('UPDATE notifications SET read_at = COALESCE(read_at, now()) WHERE user_id = $1', [req.user.id]);
  res.json({ success: true });
}));

router.patch('/notifications/:id/read', asyncHandler(async (req, res) => {
  const result = await query('UPDATE notifications SET read_at = COALESCE(read_at, now()) WHERE id = $1 AND user_id = $2 RETURNING id', [req.params.id, req.user.id]);
  if (!result.rowCount) throw new ApiError(404, 'Notification not found.', 'NOTIFICATION_NOT_FOUND');
  res.json({ success: true });
}));

router.post('/push-devices', asyncHandler(async (req, res) => {
  const input = z.object({ expoPushToken: z.string().min(20).max(512), platform: z.enum(['ios','android','web']).optional(), deviceName: z.string().max(120).optional() }).parse(req.body);
  if (!input.expoPushToken.startsWith('ExponentPushToken[') && !input.expoPushToken.startsWith('ExpoPushToken[')) throw new ApiError(400, 'This does not look like an Expo push token.', 'INVALID_PUSH_TOKEN');
  await query(
    `INSERT INTO push_devices (user_id, expo_push_token, device_platform, device_name, last_seen_at, is_active)
     VALUES ($1,$2,$3,$4,now(),true)
     ON CONFLICT (expo_push_token) DO UPDATE SET user_id = EXCLUDED.user_id, device_platform = EXCLUDED.device_platform,
       device_name = EXCLUDED.device_name, last_seen_at = now(), is_active = true`,
    [req.user.id, input.expoPushToken, input.platform || null, input.deviceName || null],
  );
  res.status(201).json({ success: true });
}));

router.delete('/push-devices', asyncHandler(async (req, res) => {
  const input = z.object({ expoPushToken: z.string().min(20).max(512) }).parse(req.body);
  await query('UPDATE push_devices SET is_active = false WHERE user_id = $1 AND expo_push_token = $2', [req.user.id, input.expoPushToken]);
  res.json({ success: true });
}));

router.get('/travel-history', requireRole('guest'), asyncHandler(async (req, res) => {
  const rows = await query(
    `SELECT b.id, b.booking_reference, b.property_id, b.property_name_snapshot AS property_name,
            b.room_type_name_snapshot AS room_type, b.check_in, b.check_out, b.status, b.total_amount, b.currency,
            (SELECT r.id FROM reviews r WHERE r.booking_id = b.id) AS review_id
       FROM bookings b WHERE b.guest_id = $1 ORDER BY b.check_in DESC LIMIT 100`,
    [req.user.id],
  );
  res.json({ success: true, stays: rows.rows });
}));

module.exports = router;
