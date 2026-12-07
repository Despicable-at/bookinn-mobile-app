const express = require('express');
const crypto = require('node:crypto');
const { z } = require('zod');
const { query, withTransaction } = require('../db/pool');
const { requireHost } = require('../middleware/auth');
const { ApiError, asyncHandler } = require('../utils/errors');
const { paystackRequest } = require('../services/paystack');
const { encryptSensitive } = require('../utils/crypto');
const { notifyPlatformAdmins } = require('../services/refunds');
const { env } = require('../config/env');

const router = express.Router();
router.use(...requireHost);

router.get('/overview', asyncHandler(async (req, res) => {
  const period = req.query.period === 'week' ? 'week' : 'month';
  const [properties, bookings, revenue, messages, monthly] = await Promise.all([
    query(
      `SELECT count(*)::int AS total,
              count(*) FILTER (WHERE status = 'published')::int AS published,
              count(*) FILTER (WHERE status = 'draft')::int AS drafts,
              COALESCE((SELECT sum(rt.available_units)::int FROM room_types rt JOIN properties p2 ON p2.id = rt.property_id WHERE p2.host_id = $1 AND p2.status = 'published' AND rt.is_active = true),0)::int AS units_available
         FROM properties WHERE host_id = $1 AND status <> 'archived'`, [req.user.id],
    ),
    query("SELECT count(*)::int AS total, count(*) FILTER (WHERE status = 'pending_payment')::int AS pending, count(*) FILTER (WHERE status IN ('confirmed','checked_in'))::int AS upcoming, count(*) FILTER (WHERE status = 'completed')::int AS completed FROM bookings WHERE host_id = $1", [req.user.id]),
    query(
      `SELECT COALESCE(sum(total_amount) FILTER (WHERE status IN ('confirmed','checked_in','completed')),0)::numeric(14,2) AS gross_revenue,
              COALESCE(sum(platform_fee) FILTER (WHERE status IN ('confirmed','checked_in','completed')),0)::numeric(14,2) AS platform_fees,
              COALESCE(sum(total_amount - platform_fee) FILTER (WHERE status IN ('confirmed','checked_in','completed')),0)::numeric(14,2) AS net_revenue
         FROM bookings WHERE host_id = $1`, [req.user.id],
    ),
    query("SELECT count(*)::int AS unread FROM messages m JOIN conversation_participants cp ON cp.conversation_id = m.conversation_id AND cp.user_id = $1 WHERE m.sender_id <> $1 AND m.created_at > COALESCE(cp.last_read_at,'epoch'::timestamptz)", [req.user.id]),
    query(
      `WITH buckets AS (
         SELECT date_trunc($2, now()) - (n * CASE WHEN $2 = 'week' THEN interval '1 week' ELSE interval '1 month' END) AS bucket
           FROM generate_series(5,0,-1) AS series(n)
       )
       SELECT bucket,
              CASE WHEN $2 = 'week' THEN to_char(bucket, 'DD Mon') ELSE to_char(bucket, 'Mon') END AS label,
              COALESCE(sum(b.total_amount) FILTER (WHERE b.status IN ('confirmed','checked_in','completed')),0)::numeric(14,2) AS gross_revenue,
              COALESCE(sum(b.total_amount - b.platform_fee) FILTER (WHERE b.status IN ('confirmed','checked_in','completed')),0)::numeric(14,2) AS net_revenue,
              count(b.id) FILTER (WHERE b.status IN ('confirmed','checked_in','completed'))::int AS bookings
         FROM buckets LEFT JOIN bookings b ON b.host_id = $1 AND date_trunc($2, b.created_at) = buckets.bucket
        GROUP BY bucket ORDER BY bucket`, [req.user.id, period],
    ),
  ]);
  const recent = await query(
    `SELECT b.id, b.booking_reference, b.property_name_snapshot AS property_name, b.room_type_name_snapshot AS room_type,
            b.check_in, b.check_out, b.total_amount, b.status, b.created_at, u.full_name AS guest_name
       FROM bookings b JOIN users u ON u.id = b.guest_id WHERE b.host_id = $1 ORDER BY b.created_at DESC LIMIT 8`,
    [req.user.id],
  );
  res.json({ success: true, overview: { properties: properties.rows[0], bookings: bookings.rows[0], revenue: revenue.rows[0], unreadMessages: messages.rows[0].unread, recentBookings: recent.rows, timeline: monthly.rows, period } });
}));

router.get('/analytics', asyncHandler(async (req, res) => {
  const propertyId = typeof req.query.propertyId === 'string' ? req.query.propertyId : null;
  if (propertyId) {
    const owner = await query('SELECT id, name FROM properties WHERE id = $1 AND host_id = $2', [propertyId, req.user.id]);
    if (!owner.rowCount) throw new ApiError(404, 'Listing not found.', 'PROPERTY_NOT_FOUND');
  }
  const from = typeof req.query.from === 'string' ? req.query.from : '2000-01-01';
  const to = typeof req.query.to === 'string' ? req.query.to : '2999-12-31';
  const summary = await query(
    `SELECT p.id AS property_id, p.name, p.status,
       count(b.id)::int AS bookings,
       count(b.id) FILTER (WHERE b.status IN ('confirmed','checked_in','completed'))::int AS paid_bookings,
       count(b.id) FILTER (WHERE b.status = 'cancelled')::int AS cancelled_bookings,
       COALESCE(sum(b.total_amount) FILTER (WHERE b.status IN ('confirmed','checked_in','completed')),0)::numeric(14,2) AS gross_revenue,
       COALESCE(sum(b.platform_fee) FILTER (WHERE b.status IN ('confirmed','checked_in','completed')),0)::numeric(14,2) AS platform_fees
      FROM properties p LEFT JOIN bookings b ON b.property_id = p.id AND b.created_at::date BETWEEN $2::date AND $3::date
     WHERE p.host_id = $1 AND p.status <> 'archived' AND ($4::uuid IS NULL OR p.id = $4)
     GROUP BY p.id ORDER BY gross_revenue DESC`,
    [req.user.id, from, to, propertyId],
  );
  const bookingValues = [req.user.id, from, to, propertyId];
  const rows = await query(
    `SELECT b.id, b.booking_reference, b.property_id, b.property_name_snapshot AS property_name,
       b.room_type_name_snapshot AS room_type, b.guest_name_snapshot AS guest_name,
       b.check_in, b.check_out, b.total_amount, b.status, b.created_at AS booked_at, b.guests, b.units
      FROM bookings b WHERE b.host_id = $1 AND b.created_at::date BETWEEN $2::date AND $3::date
        AND ($4::uuid IS NULL OR b.property_id = $4) ORDER BY b.created_at DESC LIMIT 250`, bookingValues,
  );
  const roomStats = await query(
    `SELECT rt.id, rt.property_id, p.name AS property_name, rt.name AS room_type,
       rt.price::numeric(12,2) AS current_price, rt.price_period, rt.available_units,
       count(b.id)::int AS bookings,
       COALESCE(sum(b.total_amount) FILTER (WHERE b.status IN ('confirmed','checked_in','completed')),0)::numeric(14,2) AS revenue
      FROM room_types rt JOIN properties p ON p.id = rt.property_id
      LEFT JOIN bookings b ON b.room_type_id = rt.id AND b.created_at::date BETWEEN $2::date AND $3::date
     WHERE p.host_id = $1 AND p.status <> 'archived' AND ($4::uuid IS NULL OR p.id = $4)
     GROUP BY rt.id, p.name ORDER BY p.name, revenue DESC`, bookingValues,
  );
  const period = req.query.period === 'week' ? 'week' : 'month';
  const timeline = await query(
    `WITH buckets AS (
       SELECT date_trunc($5, now()) - (n * CASE WHEN $5 = 'week' THEN interval '1 week' ELSE interval '1 month' END) AS bucket
         FROM generate_series(5,0,-1) AS series(n)
     )
     SELECT bucket,
            CASE WHEN $5 = 'week' THEN to_char(bucket, 'DD Mon') ELSE to_char(bucket, 'Mon') END AS label,
            COALESCE(sum(b.total_amount) FILTER (WHERE b.status IN ('confirmed','checked_in','completed')),0)::numeric(14,2) AS gross_revenue,
            count(b.id) FILTER (WHERE b.status IN ('confirmed','checked_in','completed'))::int AS bookings
       FROM buckets LEFT JOIN bookings b ON b.host_id = $1 AND date_trunc($5, b.created_at) = buckets.bucket
        AND b.created_at::date BETWEEN $2::date AND $3::date AND ($4::uuid IS NULL OR b.property_id = $4)
      GROUP BY bucket ORDER BY bucket`, [...bookingValues, period],
  );
  res.json({ success: true, filters: { from, to, propertyId, period }, properties: summary.rows, roomTypes: roomStats.rows, bookings: rows.rows, timeline: timeline.rows });
}));

router.get('/payout/balance', asyncHandler(async (req, res) => {
  const result = await query('SELECT COALESCE(sum(amount),0)::numeric(14,2) AS available_balance FROM ledger_entries WHERE host_id = $1', [req.user.id]);
  const pending = await query("SELECT COALESCE(sum(amount),0)::numeric(14,2) AS pending FROM host_payouts WHERE host_id = $1 AND status IN ('pending','processing')", [req.user.id]);
  const account = await query('SELECT id, payout_type, account_name, network_code, account_number_last4, is_primary, verified_at FROM payout_accounts WHERE host_id = $1 AND is_active = true ORDER BY is_primary DESC, created_at DESC', [req.user.id]);
  const ledgerBalance = Number(result.rows[0].available_balance);
  const pendingPayouts = Number(pending.rows[0].pending);
  res.json({ success: true, availableBalance: Math.max(0, ledgerBalance - pendingPayouts), ledgerBalance, pendingPayouts, accounts: account.rows });
}));

router.get('/payout-accounts', asyncHandler(async (req, res) => {
  const rows = await query('SELECT id, payout_type, account_name, network_code, account_number_last4, provider_recipient_code IS NOT NULL AS provider_ready, verified_at, is_primary, is_active, created_at FROM payout_accounts WHERE host_id = $1 ORDER BY is_primary DESC, created_at DESC', [req.user.id]);
  res.json({ success: true, accounts: rows.rows });
}));

router.post('/payout-accounts', asyncHandler(async (req, res) => {
  const input = z.object({ accountName: z.string().trim().min(2).max(140), phone: z.string().trim().min(9).max(20), network: z.enum(['mtn','atl','vod']), isPrimary: z.boolean().optional().default(true) }).parse(req.body);
  const digits = input.phone.replace(/\D/g, '');
  if (digits.length < 9 || digits.length > 12) throw new ApiError(400, 'Enter a valid Ghana Mobile Money number.', 'INVALID_MOMO_NUMBER');
  let recipient = null;
  if (env.paymentMode === 'paystack' && env.paystackSecretKey) {
    recipient = await paystackRequest('/transferrecipient', { method: 'POST', body: {
      type: 'mobile_money', name: input.accountName, account_number: input.phone, bank_code: input.network.toUpperCase(), currency: 'GHS',
    } });
  }
  const encrypted = encryptSensitive(input.phone);
  const account = await withTransaction(async (client) => {
    if (input.isPrimary) await client.query('UPDATE payout_accounts SET is_primary = false WHERE host_id = $1', [req.user.id]);
    return client.query(
      `INSERT INTO payout_accounts (host_id, payout_type, account_name, network_code, account_number_encrypted, account_number_last4, provider_recipient_code, verified_at, is_primary)
       VALUES ($1,'mobile_money',$2,$3,$4,$5,$6,$7,$8)
       RETURNING id, payout_type, account_name, network_code, account_number_last4, provider_recipient_code IS NOT NULL AS provider_ready, verified_at, is_primary`,
      [req.user.id, input.accountName, input.network, encrypted, digits.slice(-4), recipient?.recipient_code || null, recipient ? new Date() : null, input.isPrimary],
    ).then((result) => result.rows[0]);
  });
  res.status(201).json({ success: true, account });
}));

router.patch('/payout-accounts/:id/primary', asyncHandler(async (req, res) => {
  const account = await query('SELECT id FROM payout_accounts WHERE id = $1 AND host_id = $2 AND is_active = true', [req.params.id, req.user.id]);
  if (!account.rowCount) throw new ApiError(404, 'Payout account not found.', 'PAYOUT_ACCOUNT_NOT_FOUND');
  await withTransaction(async (client) => {
    await client.query('UPDATE payout_accounts SET is_primary = false WHERE host_id = $1', [req.user.id]);
    await client.query('UPDATE payout_accounts SET is_primary = true WHERE id = $1', [req.params.id]);
  });
  res.json({ success: true });
}));

router.delete('/payout-accounts/:id', asyncHandler(async (req, res) => {
  const result = await query('UPDATE payout_accounts SET is_active = false, is_primary = false WHERE id = $1 AND host_id = $2 RETURNING id', [req.params.id, req.user.id]);
  if (!result.rowCount) throw new ApiError(404, 'Payout account not found.', 'PAYOUT_ACCOUNT_NOT_FOUND');
  res.json({ success: true });
}));

router.get('/payouts', asyncHandler(async (req, res) => {
  const rows = await query(
    `SELECT hp.id, hp.amount, hp.currency, hp.provider_reference, hp.status, hp.narration, hp.failure_reason, hp.created_at, hp.processed_at,
            pa.account_name, pa.network_code, pa.account_number_last4
       FROM host_payouts hp JOIN payout_accounts pa ON pa.id = hp.payout_account_id
      WHERE hp.host_id = $1 ORDER BY hp.created_at DESC LIMIT 100`, [req.user.id],
  );
  res.json({ success: true, payouts: rows.rows });
}));

router.post('/payouts', asyncHandler(async (req, res) => {
  const input = z.object({ amount: z.number().positive().max(1000000), payoutAccountId: z.string().uuid().optional(), narration: z.string().trim().max(180).optional() }).parse(req.body);
  const payoutId = await withTransaction(async (client) => {
    await client.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [req.user.id]);
    const accountResult = await client.query(
      `SELECT * FROM payout_accounts WHERE host_id = $1 AND is_active = true AND verified_at IS NOT NULL
        AND ($2::uuid IS NULL OR id = $2) ORDER BY is_primary DESC LIMIT 1 FOR UPDATE`,
      [req.user.id, input.payoutAccountId || null],
    );
    const account = accountResult.rows[0];
    if (!account || !account.provider_recipient_code || env.paymentMode !== 'paystack') throw new ApiError(503, 'MoMo payout details can be saved now, but automatic transfers are disabled. BookInn will enable payouts when a payment provider is approved.', 'PAYOUTS_DISABLED');
    const ledger = await client.query('SELECT COALESCE(sum(amount),0)::numeric(14,2) AS balance FROM ledger_entries WHERE host_id = $1', [req.user.id]);
    const balance = Number(ledger.rows[0].balance);
    const pending = await client.query("SELECT COALESCE(sum(amount),0)::numeric(14,2) AS total FROM host_payouts WHERE host_id = $1 AND status IN ('pending','processing')", [req.user.id]);
    const available = balance - Number(pending.rows[0].total);
    if (input.amount > available) throw new ApiError(400, `Your available payout balance is ₵${Math.max(0, available).toFixed(2)}.`, 'INSUFFICIENT_PAYOUT_BALANCE');
    const reference = `BIPAYOUT-${Date.now()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const inserted = await client.query(
      `INSERT INTO host_payouts (host_id, payout_account_id, amount, provider_reference, status, narration, initiated_by)
       VALUES ($1,$2,$3,$4,'processing',$5,$1) RETURNING id`,
      [req.user.id, account.id, input.amount, reference, input.narration || 'BookInn host payout'],
    );
    return inserted.rows[0].id;
  });
  const payout = (await query('SELECT hp.*, pa.provider_recipient_code FROM host_payouts hp JOIN payout_accounts pa ON pa.id = hp.payout_account_id WHERE hp.id = $1', [payoutId])).rows[0];
  try {
    const transfer = await paystackRequest('/transfer', { method: 'POST', body: {
      source: 'balance', amount: Math.round(Number(payout.amount) * 100), recipient: payout.provider_recipient_code,
      reason: payout.narration || 'BookInn host payout', reference: payout.provider_reference,
    } });
    await query('UPDATE host_payouts SET provider_transfer_code = $2, status = $3 WHERE id = $1', [payout.id, transfer.transfer_code || null, transfer.status === 'success' ? 'success' : 'processing']);
    if (transfer.status === 'success') await query("INSERT INTO ledger_entries (host_id,payout_id,entry_type,amount,description) VALUES ($1,$2,'payout_debit',$3,'Host payout')", [req.user.id, payout.id, -Number(payout.amount)]);
    res.status(201).json({ success: true, payout: { id: payout.id, amount: Number(payout.amount), reference: payout.provider_reference, status: transfer.status || 'processing', message: transfer.status === 'otp' ? 'Paystack requires an additional transfer OTP approval. Check your Paystack dashboard.' : 'Payout request submitted.' } });
  } catch (error) {
    // A network/5xx response may arrive after the provider accepted the transfer.
    // Keep the payout in processing (therefore reserved from available balance)
    // until the webhook or dashboard reconciliation gives a definitive outcome.
    await query("UPDATE host_payouts SET status = 'processing', failure_reason = $2 WHERE id = $1", [payout.id, `Provider response uncertain; reconcile before retrying. ${error.message}`.slice(0, 500)]).catch(() => {});
    await notifyPlatformAdmins(
      'Host payout needs reconciliation',
      `The Paystack response for payout ${payout.provider_reference} could not be confirmed. Check the Paystack dashboard before retrying.`,
      { payoutId: payout.id, hostId: req.user.id, reference: payout.provider_reference },
    ).catch(() => {});
    throw new ApiError(502, 'The payout provider response could not be confirmed. Your amount remains reserved while BookInn checks the transfer. Please do not submit it again.', 'PAYOUT_PROVIDER_UNCERTAIN');
  }
}));

module.exports = router;
