const express = require('express');
const { z } = require('zod');
const { query, withTransaction } = require('../db/pool');
const { authRequired } = require('../middleware/auth');
const { ApiError, asyncHandler } = require('../utils/errors');
const { createNotification } = require('../services/notifications');

const router = express.Router();
router.use(authRequired);

router.get('/', asyncHandler(async (req, res) => {
  const result = await query(
    `SELECT c.id, c.subject, c.property_id, c.booking_id, c.last_message_at,
       (SELECT jsonb_agg(jsonb_build_object('id', u.id, 'name', u.full_name, 'role', u.role))
          FROM conversation_participants cp2 JOIN users u ON u.id = cp2.user_id
         WHERE cp2.conversation_id = c.id AND cp2.user_id <> $1) AS participants,
       (SELECT jsonb_build_object('id', m.id, 'body', m.body, 'senderId', m.sender_id, 'createdAt', m.created_at)
          FROM messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC LIMIT 1) AS last_message,
       (SELECT COUNT(*)::int FROM messages m WHERE m.conversation_id = c.id AND m.sender_id <> $1 AND m.created_at > COALESCE(cp.last_read_at, 'epoch'::timestamptz)) AS unread_count
      FROM conversations c JOIN conversation_participants cp ON cp.conversation_id = c.id AND cp.user_id = $1
     ORDER BY c.last_message_at DESC NULLS LAST, c.created_at DESC LIMIT 100`,
    [req.user.id],
  );
  res.json({ success: true, conversations: result.rows });
}));

router.post('/', asyncHandler(async (req, res) => {
  const input = z.object({ propertyId: z.string().uuid().optional(), bookingId: z.string().uuid().optional(), message: z.string().trim().min(1).max(5000), subject: z.string().trim().max(180).optional() }).refine((value) => value.propertyId || value.bookingId, 'A propertyId or bookingId is required.').parse(req.body);
  const conversation = await withTransaction(async (client) => {
    let hostId;
    let guestId;
    let propertyId = input.propertyId || null;
    let bookingId = input.bookingId || null;
    if (bookingId) {
      const booking = await client.query('SELECT id, guest_id, host_id, property_id FROM bookings WHERE id = $1', [bookingId]);
      const row = booking.rows[0];
      if (!row || (row.guest_id !== req.user.id && row.host_id !== req.user.id)) throw new ApiError(404, 'Booking not found for this account.', 'BOOKING_NOT_FOUND');
      hostId = row.host_id; guestId = row.guest_id; propertyId = row.property_id;
    } else {
      if (req.user.role !== 'guest') throw new ApiError(403, 'Hosts can start conversations only from a guest inquiry or booking.', 'CONVERSATION_NOT_ALLOWED');
      const property = await client.query("SELECT id, host_id FROM properties WHERE id = $1 AND status = 'published'", [propertyId]);
      if (!property.rowCount) throw new ApiError(404, 'Property not found.', 'PROPERTY_NOT_FOUND');
      hostId = property.rows[0].host_id; guestId = req.user.id;
    }
    const existing = await client.query(
      `SELECT c.id FROM conversations c
        JOIN conversation_participants a ON a.conversation_id = c.id AND a.user_id = $1
        JOIN conversation_participants b ON b.conversation_id = c.id AND b.user_id = $2
       WHERE c.property_id IS NOT DISTINCT FROM $3::uuid AND c.booking_id IS NOT DISTINCT FROM $4::uuid
       ORDER BY c.created_at DESC LIMIT 1`,
      [guestId, hostId, propertyId, bookingId],
    );
    let conversationId = existing.rows[0]?.id;
    if (!conversationId) {
      const created = await client.query('INSERT INTO conversations (property_id, booking_id, subject, created_by) VALUES ($1,$2,$3,$4) RETURNING id', [propertyId, bookingId, input.subject || null, req.user.id]);
      conversationId = created.rows[0].id;
      await client.query('INSERT INTO conversation_participants (conversation_id, user_id) VALUES ($1,$2),($1,$3)', [conversationId, guestId, hostId]);
    }
    const message = await client.query('INSERT INTO messages (conversation_id, sender_id, body) VALUES ($1,$2,$3) RETURNING *', [conversationId, req.user.id, input.message]);
    await client.query('UPDATE conversations SET last_message_at = now() WHERE id = $1', [conversationId]);
    return { id: conversationId, message: message.rows[0], recipientId: req.user.id === guestId ? hostId : guestId };
  });
  await createNotification(conversation.recipientId, 'new_message', 'New BookInn message', `${req.user.full_name} sent you a message.`, { conversationId: conversation.id }).catch(() => {});
  res.status(201).json({ success: true, conversationId: conversation.id, message: conversation.message });
}));

router.get('/:id/messages', asyncHandler(async (req, res) => {
  const participant = await query('SELECT 1 FROM conversation_participants WHERE conversation_id = $1 AND user_id = $2', [req.params.id, req.user.id]);
  if (!participant.rowCount) throw new ApiError(404, 'Conversation not found.', 'CONVERSATION_NOT_FOUND');
  const before = req.query.before ? new Date(String(req.query.before)) : null;
  const rows = await query(
    `SELECT m.id, m.sender_id, u.full_name AS sender_name, m.body, m.attachment_url, m.created_at, m.edited_at
       FROM messages m JOIN users u ON u.id = m.sender_id
      WHERE m.conversation_id = $1 AND ($2::timestamptz IS NULL OR m.created_at < $2)
      ORDER BY m.created_at DESC LIMIT 50`,
    [req.params.id, before && Number.isFinite(before.getTime()) ? before : null],
  );
  res.json({ success: true, messages: rows.rows.reverse() });
}));

router.post('/:id/messages', asyncHandler(async (req, res) => {
  const input = z.object({ body: z.string().trim().max(5000).optional(), attachmentUrl: z.string().url().max(1000).optional() }).refine((value) => value.body || value.attachmentUrl, 'A message or attachment is required.').parse(req.body);
  const result = await withTransaction(async (client) => {
    const participant = await client.query('SELECT user_id FROM conversation_participants WHERE conversation_id = $1 AND user_id <> $2 LIMIT 1', [req.params.id, req.user.id]);
    const membership = await client.query('SELECT 1 FROM conversation_participants WHERE conversation_id = $1 AND user_id = $2', [req.params.id, req.user.id]);
    if (!membership.rowCount || !participant.rowCount) throw new ApiError(404, 'Conversation not found.', 'CONVERSATION_NOT_FOUND');
    const created = await client.query('INSERT INTO messages (conversation_id, sender_id, body, attachment_url) VALUES ($1,$2,$3,$4) RETURNING *', [req.params.id, req.user.id, input.body || '', input.attachmentUrl || null]);
    await client.query('UPDATE conversations SET last_message_at = now() WHERE id = $1', [req.params.id]);
    await client.query('UPDATE conversation_participants SET last_read_at = now() WHERE conversation_id = $1 AND user_id = $2', [req.params.id, req.user.id]);
    return { message: created.rows[0], recipientId: participant.rows[0].user_id };
  });
  await createNotification(result.recipientId, 'new_message', 'New BookInn message', `${req.user.full_name} sent you a message.`, { conversationId: req.params.id }).catch(() => {});
  res.status(201).json({ success: true, message: result.message });
}));

router.patch('/:id/read', asyncHandler(async (req, res) => {
  const result = await query('UPDATE conversation_participants SET last_read_at = now() WHERE conversation_id = $1 AND user_id = $2 RETURNING conversation_id', [req.params.id, req.user.id]);
  if (!result.rowCount) throw new ApiError(404, 'Conversation not found.', 'CONVERSATION_NOT_FOUND');
  res.json({ success: true });
}));

module.exports = router;
