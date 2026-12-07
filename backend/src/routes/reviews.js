const express = require('express');
const { z } = require('zod');
const { query, withTransaction } = require('../db/pool');
const { authRequired, requireRole, requireHost } = require('../middleware/auth');
const { ApiError, asyncHandler } = require('../utils/errors');
const { createNotification } = require('../services/notifications');

const router = express.Router();

router.get('/property/:propertyId', asyncHandler(async (req, res) => {
  const result = await query(
    `SELECT r.id, r.rating, r.title, r.body, r.created_at, r.host_reply, r.host_replied_at,
            u.full_name AS guest_name, u.avatar_url AS guest_avatar,
            rt.name AS room_type_name
       FROM reviews r JOIN users u ON u.id = r.guest_id LEFT JOIN room_types rt ON rt.id = r.room_type_id
      WHERE r.property_id = $1 AND r.status = 'published' ORDER BY r.created_at DESC LIMIT 100`,
    [req.params.propertyId],
  );
  res.json({ success: true, reviews: result.rows });
}));

router.post('/', authRequired, requireRole('guest'), asyncHandler(async (req, res) => {
  const input = z.object({ bookingId: z.string().uuid(), rating: z.number().int().min(1).max(5), title: z.string().trim().max(140).optional(), body: z.string().trim().min(10).max(3000) }).parse(req.body);
  const review = await withTransaction(async (client) => {
    const found = await client.query('SELECT * FROM bookings WHERE id = $1 AND guest_id = $2 FOR UPDATE', [input.bookingId, req.user.id]);
    const booking = found.rows[0];
    if (!booking) throw new ApiError(404, 'Booking not found.', 'BOOKING_NOT_FOUND');
    const checkoutDate = booking.check_out instanceof Date ? booking.check_out.toISOString().slice(0, 10) : String(booking.check_out).slice(0, 10);
    if (!['confirmed','checked_in','completed'].includes(booking.status) || checkoutDate > new Date().toISOString().slice(0, 10)) throw new ApiError(403, 'You can review this stay only after its checkout date has passed.', 'REVIEW_NOT_ELIGIBLE');
    const existing = await client.query('SELECT id FROM reviews WHERE booking_id = $1', [booking.id]);
    if (existing.rowCount) throw new ApiError(409, 'A review has already been submitted for this booking.', 'REVIEW_ALREADY_SUBMITTED');
    const created = await client.query(
      `INSERT INTO reviews (booking_id, property_id, room_type_id, guest_id, rating, title, body, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,'published') RETURNING *`,
      [booking.id, booking.property_id, booking.room_type_id, req.user.id, input.rating, input.title || null, input.body],
    );
    await client.query("UPDATE bookings SET status = 'completed', completed_at = COALESCE(completed_at, now()) WHERE id = $1", [booking.id]);
    await client.query(
      `UPDATE properties SET rating_average = (SELECT ROUND(AVG(rating)::numeric,2) FROM reviews WHERE property_id = $1 AND status = 'published'),
       rating_count = (SELECT COUNT(*)::int FROM reviews WHERE property_id = $1 AND status = 'published') WHERE id = $1`,
      [booking.property_id],
    );
    return created.rows[0];
  });
  const host = await query('SELECT host_id FROM properties WHERE id = $1', [review.property_id]);
  if (host.rows[0]) await createNotification(host.rows[0].host_id, 'new_review', 'New property review', 'A guest has reviewed one of your stays.', { propertyId: review.property_id, reviewId: review.id }).catch(() => {});
  res.status(201).json({ success: true, review });
}));

router.post('/:id/reply', ...requireHost, asyncHandler(async (req, res) => {
  const input = z.object({ body: z.string().trim().min(3).max(2000) }).parse(req.body);
  const result = await query(
    `UPDATE reviews r SET host_reply = $3, host_replied_at = now()
      FROM properties p WHERE r.id = $1 AND p.id = r.property_id AND p.host_id = $2 RETURNING r.id`,
    [req.params.id, req.user.id, input.body],
  );
  if (!result.rowCount) throw new ApiError(404, 'Review not found for one of your properties.', 'REVIEW_NOT_FOUND');
  res.json({ success: true });
}));

module.exports = router;
