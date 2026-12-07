const express = require('express');
const bcrypt = require('bcryptjs');
const { z } = require('zod');
const { query, withTransaction } = require('../db/pool');
const { authRequired, requireRole } = require('../middleware/auth');
const { ApiError, asyncHandler } = require('../utils/errors');
const { randomToken } = require('../utils/crypto');
const { issueHostActivation } = require('../services/host-activation');
const { createNotification } = require('../services/notifications');

const router = express.Router();
const propertyTypes = ['apartment', 'hotel', 'hostel', 'guest_house'];

// This public endpoint is intended for the existing BookInn website host-application form.
router.post('/', asyncHandler(async (req, res) => {
  const input = z.object({
    applicantName: z.string().trim().min(2).max(140),
    email: z.string().trim().email().max(254),
    phone: z.string().trim().min(7).max(30),
    businessName: z.string().trim().min(2).max(180),
    propertyTypes: z.array(z.enum(propertyTypes)).min(1).max(4),
    businessAddress: z.string().trim().max(500).optional(),
    websiteUrl: z.string().url().max(500).optional().or(z.literal('')),
    notes: z.string().trim().max(3000).optional(),
    documents: z.array(z.object({ name: z.string().max(180), url: z.string().url().max(1000) })).max(12).optional(),
  }).parse(req.body);
  const existing = await query(
    `SELECT id FROM host_applications WHERE applicant_email_normalized = $1 AND status = 'pending'`,
    [input.email.toLowerCase()],
  );
  if (existing.rowCount) throw new ApiError(409, 'There is already a pending host application for this email.', 'APPLICATION_ALREADY_PENDING');
  const applicantUser = await query('SELECT id, role FROM users WHERE email_normalized = $1', [input.email.toLowerCase()]);
  if (applicantUser.rows[0]?.role === 'admin') throw new ApiError(400, 'Administrator accounts cannot apply to become hosts.', 'ADMIN_CANNOT_HOST');
  const reference = `HA-${new Date().getUTCFullYear()}-${randomToken(5).toUpperCase()}`;
  const result = await query(
    `INSERT INTO host_applications
      (application_reference, user_id, applicant_name, applicant_email, phone, business_name, property_types, business_address, website_url, notes, documents)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb)
     RETURNING id, application_reference, applicant_name, applicant_email AS email, phone, business_name, property_types, status, created_at`,
    [reference, applicantUser.rows[0]?.id || null, input.applicantName, input.email.toLowerCase(), input.phone, input.businessName, input.propertyTypes, input.businessAddress || null, input.websiteUrl || null, input.notes || null, JSON.stringify(input.documents || [])],
  );
  res.status(201).json({ success: true, message: 'Your host application has been submitted for review.', application: result.rows[0] });
}));

router.get('/mine', authRequired, asyncHandler(async (req, res) => {
  const result = await query(
    `SELECT id, application_reference, business_name, property_types, status, decision_note, created_at, decided_at
       FROM host_applications WHERE user_id = $1 OR applicant_email_normalized = $2 ORDER BY created_at DESC`,
    [req.user.id, req.user.email.toLowerCase()],
  );
  res.json({ success: true, applications: result.rows });
}));

router.get('/admin', authRequired, requireRole('admin'), asyncHandler(async (req, res) => {
  const status = req.query.status && ['pending', 'approved', 'rejected', 'withdrawn'].includes(req.query.status) ? req.query.status : null;
  const params = status ? [status] : [];
  const result = await query(
    `SELECT ha.id, ha.application_reference, ha.applicant_name, ha.applicant_email AS email, ha.phone,
            ha.business_name, ha.property_types, ha.business_address, ha.website_url, ha.notes, ha.documents,
            ha.status, ha.decision_note, ha.created_at, ha.decided_at, ha.user_id
       FROM host_applications ha ${status ? 'WHERE ha.status = $1' : ''}
      ORDER BY CASE WHEN ha.status = 'pending' THEN 0 ELSE 1 END, ha.created_at DESC`, params,
  );
  res.json({ success: true, applications: result.rows });
}));

router.patch('/admin/:id/decision', authRequired, requireRole('admin'), asyncHandler(async (req, res) => {
  const input = z.object({ status: z.enum(['approved', 'rejected']), decisionNote: z.string().trim().max(1000).optional() }).parse(req.body);
  const outcome = await withTransaction(async (client) => {
    const found = await client.query('SELECT * FROM host_applications WHERE id = $1 FOR UPDATE', [req.params.id]);
    const application = found.rows[0];
    if (!application) throw new ApiError(404, 'Host application not found.', 'APPLICATION_NOT_FOUND');
    if (application.status !== 'pending') throw new ApiError(409, 'This host application has already been decided.', 'APPLICATION_ALREADY_DECIDED');

    let userId = application.user_id;
    let activationRequired = false;
    if (input.status === 'approved') {
      let user = userId ? (await client.query('SELECT * FROM users WHERE id = $1 FOR UPDATE', [userId])).rows[0] : null;
      if (!user) user = (await client.query('SELECT * FROM users WHERE email_normalized = $1 FOR UPDATE', [application.applicant_email_normalized])).rows[0];
      if (user?.role === 'admin') throw new ApiError(409, 'An administrator account cannot be converted into a host account.', 'ADMIN_CANNOT_HOST');
      if (!user) {
        const generatedPassword = await bcrypt.hash(randomToken(48), 12);
        const created = await client.query(
          `INSERT INTO users (full_name, email, phone, password_hash, role, account_state, host_approved_at, must_change_password)
           VALUES ($1,$2,$3,$4,'host','invited',now(),true)
           RETURNING id, full_name, email`,
          [application.applicant_name, application.applicant_email, application.phone, generatedPassword],
        );
        user = { ...created.rows[0], role: 'host', account_state: 'invited' };
        activationRequired = true;
      } else {
        const needsActivation = !user.email_verified_at;
        await client.query(
          `UPDATE users SET role = 'host', host_approved_at = COALESCE(host_approved_at, now()),
             account_state = CASE WHEN $3::boolean THEN 'invited'::account_state ELSE 'active'::account_state END,
             must_change_password = CASE WHEN $3::boolean THEN true ELSE must_change_password END,
             phone = COALESCE(phone, $2) WHERE id = $1`,
          [user.id, application.phone, needsActivation],
        );
        activationRequired = needsActivation;
      }
      userId = user.id;
    }
    const updated = await client.query(
      `UPDATE host_applications SET status = $2, decision_note = $3, decided_by = $4, decided_at = now(), user_id = $5
        WHERE id = $1 RETURNING id, application_reference, applicant_name, applicant_email AS email, business_name, status, decided_at, user_id`,
      [application.id, input.status, input.decisionNote || null, req.user.id, userId],
    );
    await client.query(
      `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, ip_address, details)
       VALUES ($1, $2, 'host_application', $3, $4, $5::jsonb)`,
      [req.user.id, `host_application_${input.status}`, application.id, req.ip || null, JSON.stringify({ reference: application.application_reference, applicantEmail: application.applicant_email })],
    );
    return { application: updated.rows[0], activationRequired, userId };
  });

  if (input.status === 'approved') {
    if (outcome.activationRequired) await issueHostActivation(outcome.userId, req);
    else if (outcome.userId) await createNotification(outcome.userId, 'host_approval', 'Host application approved', 'Your BookInn host application has been approved. You can now access the host workspace.', { applicationId: outcome.application.id }).catch(() => {});
  }
  res.json({ success: true, application: outcome.application, activationRequired: outcome.activationRequired, message: input.status === 'approved' ? 'Host application approved.' : 'Host application rejected.' });
}));

module.exports = router;
