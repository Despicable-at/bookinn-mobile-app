const express = require('express');
const { z } = require('zod');
const { query, withTransaction } = require('../db/pool');
const { requireAdmin } = require('../middleware/auth');
const { ApiError, asyncHandler } = require('../utils/errors');

const router = express.Router();
router.use(...requireAdmin);

router.get('/overview', asyncHandler(async (_req, res) => {
  const [users, hosts, properties, bookings, revenue, monthly, topProperties] = await Promise.all([
    query("SELECT count(*)::int AS total, count(*) FILTER (WHERE role='guest')::int AS guests, count(*) FILTER (WHERE role='host' AND host_approved_at IS NOT NULL)::int AS approved_hosts, count(*) FILTER (WHERE account_state='suspended')::int AS suspended FROM users WHERE role <> 'admin'"),
    query("SELECT count(*)::int AS total, count(*) FILTER (WHERE status='pending')::int AS pending, count(*) FILTER (WHERE status='approved')::int AS approved, count(*) FILTER (WHERE status='rejected')::int AS rejected FROM host_applications"),
    query("SELECT count(*)::int AS total, count(*) FILTER (WHERE status='published')::int AS published, count(*) FILTER (WHERE status='draft')::int AS drafts FROM properties"),
    query("SELECT count(*)::int AS total, count(*) FILTER (WHERE status='pending_payment')::int AS pending, count(*) FILTER (WHERE status IN ('confirmed','checked_in'))::int AS active, count(*) FILTER (WHERE status='completed')::int AS completed, count(*) FILTER (WHERE status='cancelled')::int AS cancelled FROM bookings"),
    query("SELECT COALESCE(sum(total_amount) FILTER (WHERE status IN ('confirmed','checked_in','completed')),0)::numeric(16,2) AS gross_booking_value, COALESCE(sum(platform_fee) FILTER (WHERE status IN ('confirmed','checked_in','completed')),0)::numeric(16,2) AS platform_fees FROM bookings"),
    query(
      `WITH months AS (
         SELECT date_trunc('month', now()) - (n * interval '1 month') AS month_start
           FROM generate_series(11,0,-1) AS series(n)
       )
       SELECT to_char(m.month_start, 'Mon YYYY') AS month,
              COALESCE(sum(b.platform_fee),0)::numeric(16,2) AS platform_revenue,
              COALESCE(sum(b.total_amount),0)::numeric(16,2) AS gross_amount,
              count(b.id)::int AS booking_count
         FROM months m LEFT JOIN bookings b ON date_trunc('month', b.created_at) = m.month_start
          AND b.status IN ('confirmed','checked_in','completed')
        GROUP BY m.month_start ORDER BY m.month_start`,
    ),
    query(
      `SELECT p.id, p.name, p.city, p.region, count(b.id)::int AS bookings,
         COALESCE(sum(b.total_amount) FILTER (WHERE b.status IN ('confirmed','checked_in','completed')),0)::numeric(16,2) AS revenue
       FROM properties p LEFT JOIN bookings b ON b.property_id = p.id
       GROUP BY p.id ORDER BY revenue DESC LIMIT 8`,
    ),
  ]);
  res.json({ success: true, overview: { users: users.rows[0], hostApplications: hosts.rows[0], properties: properties.rows[0], bookings: bookings.rows[0], revenue: revenue.rows[0], monthly: monthly.rows, topProperties: topProperties.rows } });
}));

router.get('/users', asyncHandler(async (req, res) => {
  const search = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : '';
  const role = ['guest','host','admin'].includes(req.query.role) ? req.query.role : null;
  const status = ['active','invited','suspended','closed'].includes(req.query.status) ? req.query.status : null;
  const rows = await query(
    `SELECT id, full_name, email, phone, role, account_state, email_verified_at, host_approved_at, last_login_at, created_at
       FROM users WHERE ($1::text = '' OR full_name ILIKE '%' || $1 || '%' OR email ILIKE '%' || $1 || '%')
         AND ($2::user_role IS NULL OR role = $2) AND ($3::account_state IS NULL OR account_state = $3)
       ORDER BY created_at DESC LIMIT 250`, [search, role, status],
  );
  res.json({ success: true, users: rows.rows });
}));

router.patch('/users/:id/state', asyncHandler(async (req, res) => {
  const input = z.object({ state: z.enum(['active','suspended','closed']) }).parse(req.body);
  if (req.params.id === req.user.id) throw new ApiError(400, 'You cannot suspend or close your own administrator account.', 'SELF_LOCKOUT_BLOCKED');
  const result = await query('UPDATE users SET account_state = $2 WHERE id = $1 RETURNING id, full_name, email, role, account_state', [req.params.id, input.state]);
  if (!result.rowCount) throw new ApiError(404, 'User not found.', 'USER_NOT_FOUND');
  if (input.state !== 'active') await query('UPDATE refresh_tokens SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL', [req.params.id]);
  await query(
    `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, ip_address, details)
     VALUES ($1,$2,'user',$3,$4,$5::jsonb)`,
    [req.user.id, `user_${input.state}`, req.params.id, req.ip || null, JSON.stringify({ state: input.state })],
  );
  res.json({ success: true, user: result.rows[0] });
}));

router.get('/bookings', asyncHandler(async (req, res) => {
  const status = typeof req.query.status === 'string' ? req.query.status : null;
  const rows = await query(
    `SELECT b.id, b.booking_reference, b.property_name_snapshot AS property_name, b.room_type_name_snapshot AS room_type,
       b.guest_name_snapshot AS guest_name, b.guest_email_snapshot AS guest_email, h.full_name AS host_name, h.email AS host_email,
       b.check_in, b.check_out, b.guests, b.units, b.total_amount, b.platform_fee, b.status, b.created_at
      FROM bookings b JOIN users h ON h.id = b.host_id
     WHERE ($1::text IS NULL OR b.status::text = $1) ORDER BY b.created_at DESC LIMIT 300`, [status],
  );
  res.json({ success: true, bookings: rows.rows });
}));

router.get('/payouts', asyncHandler(async (req, res) => {
  const status = typeof req.query.status === 'string' ? req.query.status : null;
  const rows = await query(
    `SELECT hp.id, hp.host_id, h.full_name AS host_name, h.email AS host_email,
            hp.amount, hp.currency, hp.provider_reference, hp.provider_transfer_code,
            hp.status, hp.narration, hp.failure_reason, hp.created_at, hp.processed_at,
            pa.account_name, pa.network_code, pa.account_number_last4
       FROM host_payouts hp
       JOIN users h ON h.id = hp.host_id
       JOIN payout_accounts pa ON pa.id = hp.payout_account_id
      WHERE ($1::text IS NULL OR hp.status::text = $1)
      ORDER BY CASE WHEN hp.status = 'processing' THEN 0 WHEN hp.status = 'pending' THEN 1 ELSE 2 END,
               hp.created_at DESC LIMIT 250`,
    [status],
  );
  res.json({ success: true, payouts: rows.rows });
}));

router.get('/refunds', asyncHandler(async (req, res) => {
  const status = typeof req.query.status === 'string' ? req.query.status : null;
  const rows = await query(
    `SELECT r.id, r.provider_reference, r.amount, r.reason, r.status, r.created_at, r.updated_at,
            b.id AS booking_id, b.booking_reference, b.property_name_snapshot AS property_name,
            g.full_name AS guest_name, g.email AS guest_email,
            h.full_name AS host_name, h.email AS host_email, p.reference AS payment_reference
       FROM refunds r
       JOIN bookings b ON b.id = r.booking_id
       JOIN payments p ON p.id = r.payment_id
       JOIN users g ON g.id = b.guest_id
       JOIN users h ON h.id = b.host_id
      WHERE ($1::text IS NULL OR r.status = $1)
      ORDER BY CASE WHEN r.status = 'manual_review' THEN 0 WHEN r.status IN ('pending','processing') THEN 1 ELSE 2 END,
               r.created_at DESC LIMIT 250`,
    [status],
  );
  res.json({ success: true, refunds: rows.rows });
}));

router.get('/audit', asyncHandler(async (req, res) => {
  const rows = await query(
    `SELECT a.id, a.action, a.entity_type, a.entity_id, a.details, a.ip_address, a.created_at, u.full_name AS actor_name, u.email AS actor_email
       FROM audit_logs a LEFT JOIN users u ON u.id = a.actor_id ORDER BY a.created_at DESC LIMIT 250`,
  );
  res.json({ success: true, logs: rows.rows });
}));

router.get('/reports/revenue', asyncHandler(async (req, res) => {
  const from = typeof req.query.from === 'string' ? req.query.from : '2000-01-01';
  const to = typeof req.query.to === 'string' ? req.query.to : '2999-12-31';
  const rows = await query(
    `SELECT p.id AS property_id, p.name AS property_name, h.id AS host_id, h.full_name AS host_name,
       count(b.id)::int AS booking_count,
       COALESCE(sum(b.total_amount) FILTER (WHERE b.status IN ('confirmed','checked_in','completed')),0)::numeric(16,2) AS gross_value,
       COALESCE(sum(b.platform_fee) FILTER (WHERE b.status IN ('confirmed','checked_in','completed')),0)::numeric(16,2) AS platform_fees
      FROM properties p JOIN users h ON h.id = p.host_id
      LEFT JOIN bookings b ON b.property_id = p.id AND b.created_at::date BETWEEN $1::date AND $2::date
     GROUP BY p.id, h.id ORDER BY gross_value DESC`, [from, to],
  );
  res.json({ success: true, from, to, rows: rows.rows });
}));

module.exports = router;
