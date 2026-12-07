const express = require('express');
const crypto = require('node:crypto');
const QRCode = require('qrcode');
const { z } = require('zod');
const { query, withTransaction } = require('../db/pool');
const { authRequired, requireRole, requireHost } = require('../middleware/auth');
const { ApiError, asyncHandler } = require('../utils/errors');
const { calculateBookingAmount, parseDateOnly } = require('../utils/pricing');
const { createNotification } = require('../services/notifications');
const { hashToken, randomToken } = require('../utils/crypto');
const { env } = require('../config/env');
const { submitBookingRefund } = require('../services/refunds');

const router = express.Router();

async function getRoomAvailability(roomTypeId, checkIn, checkOut, client = query) {
  const roomResult = await client(
    `SELECT rt.id, rt.property_id, rt.name, rt.capacity, rt.price::float8 AS price, rt.price_period,
            rt.available_units, rt.is_active, p.host_id, p.name AS property_name, p.status AS property_status
       FROM room_types rt JOIN properties p ON p.id = rt.property_id WHERE rt.id = $1`,
    [roomTypeId],
  );
  const room = roomResult.rows[0];
  if (!room || !room.is_active || room.property_status !== 'published') throw new ApiError(404, 'Room type is not available.', 'ROOM_TYPE_UNAVAILABLE');
  const reservations = await client(
    `SELECT COALESCE(SUM(units),0)::int AS reserved FROM bookings
      WHERE room_type_id = $1 AND check_in < $3::date AND check_out > $2::date
        AND (status IN ('confirmed','checked_in') OR (status = 'pending_payment' AND hold_expires_at > now()))`,
    [roomTypeId, checkIn, checkOut],
  );
  const reserved = reservations.rows[0].reserved;
  return { room, reserved, remaining: Math.max(0, room.available_units - reserved) };
}

router.get('/availability', asyncHandler(async (req, res) => {
  const input = z.object({ roomTypeId: z.string().uuid(), checkIn: z.string().date(), checkOut: z.string().date(), units: z.coerce.number().int().min(1).max(20).default(1) }).parse(req.query);
  parseDateOnly(input.checkIn, 'checkIn');
  parseDateOnly(input.checkOut, 'checkOut');
  const availability = await getRoomAvailability(input.roomTypeId, input.checkIn, input.checkOut);
  res.json({ success: true, available: availability.remaining >= input.units, availableUnits: availability.remaining, requestedUnits: input.units });
}));

router.post('/', authRequired, requireRole('guest'), asyncHandler(async (req, res) => {
  const input = z.object({ roomTypeId: z.string().uuid(), checkIn: z.string().date(), checkOut: z.string().date(), guests: z.number().int().min(1).max(30), units: z.number().int().min(1).max(20).default(1), paymentMethod: z.enum(['mobile_money', 'card', 'bank_transfer']).default('mobile_money') }).parse(req.body);
  const booking = await withTransaction(async (client) => {
    const availability = await getRoomAvailability(input.roomTypeId, input.checkIn, input.checkOut, (text, values) => client.query(text, values));
    const locked = await client.query('SELECT id, available_units FROM room_types WHERE id = $1 FOR UPDATE', [input.roomTypeId]);
    if (!locked.rowCount) throw new ApiError(404, 'Room type not found.', 'ROOM_TYPE_NOT_FOUND');
    const refreshed = await getRoomAvailability(input.roomTypeId, input.checkIn, input.checkOut, (text, values) => client.query(text, values));
    if (refreshed.remaining < input.units) throw new ApiError(409, `Only ${refreshed.remaining} unit(s) remain for the selected dates.`, 'INSUFFICIENT_AVAILABILITY');
    if (refreshed.room.capacity && input.guests > refreshed.room.capacity * input.units) throw new ApiError(400, `This selection accommodates up to ${refreshed.room.capacity * input.units} guests.`, 'GUEST_LIMIT_EXCEEDED');
    let pricing;
    try {
      pricing = calculateBookingAmount({ price: refreshed.room.price, period: refreshed.room.price_period, checkIn: input.checkIn, checkOut: input.checkOut, units: input.units, feePercent: env.bookingFeePercent });
    } catch (error) { throw new ApiError(400, error.message, 'INVALID_STAY_DATES'); }
    const userResult = await client.query('SELECT full_name, email FROM users WHERE id = $1', [req.user.id]);
    const guest = userResult.rows[0];
    const reference = `BI-${new Date().getUTCFullYear()}-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
    const inserted = await client.query(
      `INSERT INTO bookings
       (booking_reference, guest_id, host_id, property_id, room_type_id, property_name_snapshot, room_type_name_snapshot,
        guest_name_snapshot, guest_email_snapshot, check_in, check_out, guests, units, price_each_snapshot, price_period,
        billing_units, duration_days, accommodation_subtotal, platform_fee, total_amount, payment_method, hold_expires_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,now() + ($22::text || ' minutes')::interval)
       RETURNING *`,
      [reference, req.user.id, refreshed.room.host_id, refreshed.room.property_id, refreshed.room.id, refreshed.room.property_name,
        refreshed.room.name, guest.full_name, guest.email, input.checkIn, input.checkOut, input.guests, input.units,
        refreshed.room.price, refreshed.room.price_period, pricing.billingUnits, pricing.durationDays,
        pricing.accommodationSubtotal, pricing.fees, pricing.total, input.paymentMethod, String(env.bookingHoldMinutes)],
    );
    return inserted.rows[0];
  });
  await createNotification(booking.host_id, 'new_booking', 'New booking request', `${booking.guest_name_snapshot} requested ${booking.room_type_name_snapshot}.`, { bookingId: booking.id, propertyId: booking.property_id }).catch(() => {});
  res.status(201).json({ success: true, booking: bookingResponse(booking) });
}));

function bookingResponse(row) {
  return {
    id: row.id,
    reference: row.booking_reference,
    propertyId: row.property_id,
    propertyName: row.property_name_snapshot,
    roomTypeId: row.room_type_id,
    roomTypeName: row.room_type_name_snapshot,
    checkIn: row.check_in,
    checkOut: row.check_out,
    guests: row.guests,
    units: row.units,
    price: Number(row.price_each_snapshot),
    pricePeriod: row.price_period,
    durationDays: row.duration_days,
    billingUnits: row.billing_units,
    subtotal: Number(row.accommodation_subtotal),
    fees: Number(row.platform_fee),
    total: Number(row.total_amount),
    currency: row.currency,
    paymentMethod: row.payment_method,
    status: row.status,
    holdExpiresAt: row.hold_expires_at,
    createdAt: row.created_at,
  };
}

router.get('/mine', authRequired, asyncHandler(async (req, res) => {
  const rows = await query('SELECT * FROM bookings WHERE guest_id = $1 ORDER BY created_at DESC LIMIT 100', [req.user.id]);
  res.json({ success: true, bookings: rows.rows.map(bookingResponse) });
}));

router.get('/host', ...requireHost, asyncHandler(async (req, res) => {
  const status = typeof req.query.status === 'string' ? req.query.status : null;
  const rows = await query(
    `SELECT b.*, u.full_name AS guest_name FROM bookings b JOIN users u ON u.id = b.guest_id
      WHERE b.host_id = $1 AND ($2::text IS NULL OR b.status::text = $2)
      ORDER BY b.created_at DESC LIMIT 200`,
    [req.user.id, status],
  );
  res.json({ success: true, bookings: rows.rows.map((row) => ({ ...bookingResponse(row), guestName: row.guest_name })) });
}));

router.get('/:id', authRequired, asyncHandler(async (req, res) => {
  const result = await query(
    `SELECT b.* FROM bookings b WHERE b.id = $1 AND (b.guest_id = $2 OR b.host_id = $2 OR $3::boolean)`,
    [req.params.id, req.user.id, req.user.role === 'admin'],
  );
  if (!result.rowCount) throw new ApiError(404, 'Booking not found.', 'BOOKING_NOT_FOUND');
  res.json({ success: true, booking: bookingResponse(result.rows[0]) });
}));

router.post('/:id/cancel', authRequired, requireRole('guest'), asyncHandler(async (req, res) => {
  const outcome = await withTransaction(async (client) => {
    const found = await client.query('SELECT * FROM bookings WHERE id = $1 AND guest_id = $2 FOR UPDATE', [req.params.id, req.user.id]);
    const booking = found.rows[0];
    if (!booking) throw new ApiError(404, 'Booking not found.', 'BOOKING_NOT_FOUND');
    if (!['pending_payment', 'confirmed'].includes(booking.status)) throw new ApiError(409, 'This booking cannot be cancelled in its current state.', 'BOOKING_NOT_CANCELLABLE');
    const checkInDate = new Date(`${String(booking.check_in).slice(0, 10)}T00:00:00Z`);
    const hours = (checkInDate.getTime() - Date.now()) / 3600000;
    if (booking.status === 'confirmed' && hours < env.cancelHoursBeforeCheckin) throw new ApiError(409, `Bookings must be cancelled at least ${env.cancelHoursBeforeCheckin} hours before check-in. Contact support for assistance.`, 'CANCELLATION_WINDOW_CLOSED');

    let payment = null;
    let refund = null;
    if (booking.status === 'confirmed') {
      const paid = await client.query("SELECT * FROM payments WHERE booking_id = $1 AND status = 'success' ORDER BY paid_at DESC NULLS LAST LIMIT 1 FOR UPDATE", [booking.id]);
      payment = paid.rows[0];
      if (!payment) throw new ApiError(409, 'A confirmed booking has no successful payment record. Contact support before cancelling.', 'BOOKING_PAYMENT_RECORD_MISSING');
      const priorRefund = await client.query('SELECT * FROM refunds WHERE payment_id = $1 FOR UPDATE', [payment.id]);
      if (priorRefund.rowCount) throw new ApiError(409, `A refund for this payment is already ${priorRefund.rows[0].status}. Contact support if you need help.`, 'REFUND_ALREADY_EXISTS');
      const refundReference = `BIREF-${crypto.randomBytes(12).toString('hex').toUpperCase()}`;
      const refundResult = await client.query(
        `INSERT INTO refunds (payment_id, booking_id, provider_reference, amount, reason, status, created_by)
         VALUES ($1,$2,$3,$4,$5,'pending',$6) RETURNING *`,
        [payment.id, booking.id, refundReference, payment.amount, 'Guest cancelled within the BookInn cancellation window.', req.user.id],
      );
      refund = refundResult.rows[0];
      // Reserve the host's credited amount immediately, before the provider refund
      // finishes. The payout route locks the same host row, preventing a concurrent
      // payout from withdrawing funds while this cancellation refund is pending.
      await client.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [booking.host_id]);
      await client.query(
        `INSERT INTO ledger_entries (host_id, booking_id, entry_type, amount, description)
         SELECT $1,$2,'refund_debit',$3,'Guest cancellation refund reserve'
         WHERE EXISTS (SELECT 1 FROM ledger_entries WHERE booking_id = $2 AND entry_type = 'booking_credit')
         ON CONFLICT (booking_id) WHERE entry_type = 'refund_debit' DO NOTHING`,
        [booking.host_id, booking.id, -Number(booking.total_amount)],
      );
      if (Number(booking.platform_fee) > 0) await client.query(
        `INSERT INTO ledger_entries (host_id, booking_id, entry_type, amount, description)
         VALUES ($1,$2,'adjustment',$3,'Refund reversal of platform fee')
         ON CONFLICT (booking_id) WHERE entry_type = 'adjustment' AND description = 'Refund reversal of platform fee' DO NOTHING`,
        [booking.host_id, booking.id, Number(booking.platform_fee)],
      );
    }
    const updated = await client.query(
      "UPDATE bookings SET status = 'cancelled', cancelled_at = now(), cancellation_reason = $3 WHERE id = $1 AND guest_id = $2 RETURNING *",
      [booking.id, req.user.id, req.body?.reason ? String(req.body.reason).slice(0,500) : null],
    );
    return { booking: updated.rows[0], payment, refund };
  });

  let refundResult = null;
  if (outcome.refund && outcome.payment) {
    refundResult = await submitBookingRefund({ refund: outcome.refund, payment: outcome.payment, booking: outcome.booking, reason: 'Full refund for a guest cancellation within the configured cancellation window.' });
  } else {
    await createNotification(outcome.booking.host_id, 'booking_cancelled', 'Booking cancelled', `Booking ${outcome.booking.booking_reference} was cancelled by the guest.`, { bookingId: outcome.booking.id }).catch(() => {});
  }
  res.json({ success: true, booking: bookingResponse(outcome.booking), refund: refundResult });
}));

router.post('/:id/check-in', ...requireHost, asyncHandler(async (req, res) => {
  const result = await query(
    `UPDATE bookings SET status = 'checked_in', checked_in_at = now()
      WHERE id = $1 AND host_id = $2 AND status = 'confirmed' AND check_in <= CURRENT_DATE AND check_out > CURRENT_DATE RETURNING *`,
    [req.params.id, req.user.id],
  );
  if (!result.rowCount) throw new ApiError(409, 'Booking cannot be checked in. Confirmed booking and valid stay dates are required.', 'CHECKIN_NOT_ALLOWED');
  res.json({ success: true, booking: bookingResponse(result.rows[0]) });
}));

router.get('/:id/ticket', authRequired, asyncHandler(async (req, res) => {
  const result = await query('SELECT * FROM bookings WHERE id = $1 AND guest_id = $2', [req.params.id, req.user.id]);
  const booking = result.rows[0];
  if (!booking || !['confirmed','checked_in','completed'].includes(booking.status)) throw new ApiError(404, 'A confirmed booking ticket could not be found.', 'TICKET_NOT_AVAILABLE');
  let token = randomToken(32);
  if (booking.ticket_token_hash) {
    // Tickets are intentionally regenerated as a one-time secure viewing token.
    await query('UPDATE bookings SET ticket_token_hash = $2 WHERE id = $1', [booking.id, hashToken(token)]);
  } else {
    await query('UPDATE bookings SET ticket_token_hash = $2 WHERE id = $1', [booking.id, hashToken(token)]);
  }
  const payload = JSON.stringify({ reference: booking.booking_reference, token });
  const qrCodeDataUrl = await QRCode.toDataURL(payload, { errorCorrectionLevel: 'M', margin: 1, width: 420 });
  res.json({ success: true, ticket: { booking: bookingResponse(booking), qrCodeDataUrl, qrPayload: payload } });
}));

router.post('/tickets/scan', ...requireHost, asyncHandler(async (req, res) => {
  const input = z.object({ reference: z.string().min(5).max(50), token: z.string().min(20).max(100) }).parse(req.body);
  const result = await withTransaction(async (client) => {
    const found = await client.query(
      `SELECT b.* FROM bookings b WHERE b.booking_reference = $1 AND b.host_id = $2 FOR UPDATE`,
      [input.reference, req.user.id],
    );
    const booking = found.rows[0];
    if (!booking || !booking.ticket_token_hash || hashToken(input.token) !== booking.ticket_token_hash) throw new ApiError(404, 'Ticket is invalid.', 'INVALID_TICKET');
    if (!['confirmed', 'checked_in'].includes(booking.status)) throw new ApiError(409, 'Ticket is not valid for check-in.', 'TICKET_NOT_ACTIVE');
    if (booking.ticket_scanned_at) throw new ApiError(409, 'This ticket has already been scanned.', 'TICKET_ALREADY_USED');
    const updated = await client.query("UPDATE bookings SET status = 'checked_in', checked_in_at = COALESCE(checked_in_at, now()), ticket_scanned_at = now() WHERE id = $1 RETURNING *", [booking.id]);
    return updated.rows[0];
  });
  res.json({ success: true, booking: bookingResponse(result) });
}));

module.exports = router;
