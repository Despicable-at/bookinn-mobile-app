const express = require('express');
const bcrypt = require('bcryptjs');
const { z } = require('zod');
const { query, withTransaction } = require('../db/pool');
const { authRequired } = require('../middleware/auth');
const { ApiError, asyncHandler } = require('../utils/errors');
const { generateEmailCode, hashToken } = require('../utils/crypto');
const { createSession, publicUser, signAccessToken } = require('../utils/jwt');
const { randomToken } = require('../utils/crypto');
const { sendCodeEmail } = require('../services/email');

const router = express.Router();
const emailSchema = z.string().trim().email().max(254);
const passwordSchema = z.string().min(8).max(100);

async function issueEmailCode({ userId, email, purpose }) {
  const code = generateEmailCode();
  await query(
    `UPDATE email_verification_codes SET consumed_at = now()
      WHERE lower(email) = lower($1) AND purpose = $2 AND consumed_at IS NULL`,
    [email, purpose],
  );
  await query(
    `INSERT INTO email_verification_codes (user_id, email, purpose, code_hash, expires_at)
     VALUES ($1, $2, $3, $4, now() + interval '10 minutes')`,
    [userId || null, email, purpose, hashToken(code)],
  );
  return sendCodeEmail(email, code, purpose);
}

async function consumeEmailCode(client, email, purpose, code) {
  const result = await client.query(
    `SELECT id, code_hash, attempts, max_attempts FROM email_verification_codes
      WHERE lower(email) = lower($1) AND purpose = $2 AND consumed_at IS NULL AND expires_at > now()
      ORDER BY created_at DESC LIMIT 1 FOR UPDATE`,
    [email, purpose],
  );
  const record = result.rows[0];
  if (!record || record.attempts >= record.max_attempts) return false;
  if (hashToken(code) !== record.code_hash) {
    // Return a sentinel instead of throwing here: throwing would roll back the
    // attempts increment with the surrounding transaction.
    await client.query('UPDATE email_verification_codes SET attempts = attempts + 1 WHERE id = $1', [record.id]);
    return false;
  }
  await client.query('UPDATE email_verification_codes SET consumed_at = now() WHERE id = $1', [record.id]);
  return true;
}

router.post('/register', asyncHandler(async (req, res) => {
  const schema = z.object({ name: z.string().trim().min(2).max(140), email: emailSchema, phone: z.string().trim().max(30).optional(), password: passwordSchema });
  const input = schema.parse(req.body);
  const normalizedEmail = input.email.toLowerCase();
  const existing = await query('SELECT id FROM users WHERE email_normalized = $1', [normalizedEmail]);
  if (existing.rowCount) throw new ApiError(409, 'An account with this email already exists.', 'EMAIL_IN_USE');
  const passwordHash = await bcrypt.hash(input.password, 12);
  const created = await query(
    `INSERT INTO users (full_name, email, phone, password_hash, role)
     VALUES ($1, $2, $3, $4, 'guest')
     RETURNING id, full_name, email, phone, role, email_verified_at, host_approved_at, avatar_url, must_change_password`,
    [input.name, normalizedEmail, input.phone || null, passwordHash],
  );
  const delivery = await issueEmailCode({ userId: created.rows[0].id, email: normalizedEmail, purpose: 'verify_email' });
  res.status(201).json({ success: true, message: 'Account created. Verify your email with the code we sent.', emailVerificationRequired: true, user: publicUser(created.rows[0]), ...(delivery.developmentCode ? { developmentCode: delivery.developmentCode } : {}) });
}));

router.post('/verify-email', asyncHandler(async (req, res) => {
  const input = z.object({ email: emailSchema, code: z.string().regex(/^\d{6}$/) }).parse(req.body);
  const verification = await withTransaction(async (client) => {
    const validCode = await consumeEmailCode(client, input.email.toLowerCase(), 'verify_email', input.code);
    if (!validCode) return { invalidCode: true };
    const result = await client.query(
      `UPDATE users SET email_verified_at = COALESCE(email_verified_at, now())
        WHERE email_normalized = $1 AND account_state = 'active'
        RETURNING id, full_name, email, phone, role, email_verified_at, host_approved_at, avatar_url, must_change_password`,
      [input.email.toLowerCase()],
    );
    if (!result.rowCount) throw new ApiError(404, 'Account not found.', 'USER_NOT_FOUND');
    return { user: result.rows[0] };
  });
  if (verification.invalidCode) throw new ApiError(400, 'The code is invalid, expired, or has reached its attempt limit. Request a new code.', 'INVALID_CODE');
  const session = await createSession(verification.user, req);
  res.json({ success: true, ...session });
}));

router.post('/login', asyncHandler(async (req, res) => {
  const input = z.object({ email: emailSchema, password: z.string().min(1).max(100) }).parse(req.body);
  const result = await query('SELECT * FROM users WHERE email_normalized = $1 LIMIT 1', [input.email.toLowerCase()]);
  const user = result.rows[0];
  const valid = user && await bcrypt.compare(input.password, user.password_hash);
  if (!valid) throw new ApiError(401, 'Email or password is incorrect.', 'INVALID_CREDENTIALS');
  if (user.account_state === 'suspended' || user.account_state === 'closed') throw new ApiError(403, 'This account has been disabled. Contact BookInn support.', 'ACCOUNT_DISABLED');
  if (user.account_state === 'invited' || user.must_change_password) throw new ApiError(403, 'Your host account is approved but not activated. Choose Forgot Password to request an activation code and set your password.', 'HOST_ACTIVATION_REQUIRED');
  if (!user.email_verified_at) throw new ApiError(403, 'Verify your email address before signing in.', 'EMAIL_NOT_VERIFIED');
  if (user.role === 'host' && !user.host_approved_at) throw new ApiError(403, 'Your host account has not been approved.', 'HOST_NOT_APPROVED');
  await query('UPDATE users SET last_login_at = now() WHERE id = $1', [user.id]);
  const session = await createSession(user, req);
  res.json({ success: true, ...session });
}));

router.post('/refresh', asyncHandler(async (req, res) => {
  const input = z.object({ refreshToken: z.string().min(40).max(200) }).parse(req.body);
  const result = await withTransaction(async (client) => {
    const tokenResult = await client.query(
      `SELECT rt.id AS refresh_token_id, rt.user_id AS id, rt.user_id,
              u.full_name, u.email, u.phone, u.role, u.account_state,
              u.email_verified_at, u.host_approved_at, u.avatar_url, u.must_change_password
         FROM refresh_tokens rt JOIN users u ON u.id = rt.user_id
        WHERE rt.token_hash = $1 AND rt.revoked_at IS NULL AND rt.expires_at > now()
        FOR UPDATE OF rt`,
      [hashToken(input.refreshToken)],
    );
    const row = tokenResult.rows[0];
    if (!row || row.account_state !== 'active' || !row.email_verified_at || row.must_change_password) throw new ApiError(401, 'Refresh token is invalid or expired.', 'INVALID_REFRESH_TOKEN');
    const nextRefresh = randomToken(64);
    const nextId = (await client.query(
      `INSERT INTO refresh_tokens (user_id, token_hash, expires_at, user_agent, ip_address)
       VALUES ($1, $2, now() + ($3::text || ' days')::interval, $4, $5) RETURNING id`,
      [row.user_id, hashToken(nextRefresh), String(require('../config/env').env.refreshTokenDays), req.get('user-agent') || null, req.ip || null],
    )).rows[0].id;
    await client.query('UPDATE refresh_tokens SET revoked_at = now(), replaced_by = $2 WHERE id = $1', [row.refresh_token_id, nextId]);
    return { row, nextRefresh };
  });
  res.json({ success: true, accessToken: signAccessToken(result.row), refreshToken: result.nextRefresh, tokenType: 'Bearer', expiresIn: require('../config/env').env.jwtAccessTtl, user: publicUser(result.row) });
}));

router.post('/logout', authRequired, asyncHandler(async (req, res) => {
  const refreshToken = req.body?.refreshToken;
  if (refreshToken) await query('UPDATE refresh_tokens SET revoked_at = now() WHERE user_id = $1 AND token_hash = $2 AND revoked_at IS NULL', [req.user.id, hashToken(refreshToken)]);
  else await query('UPDATE refresh_tokens SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL', [req.user.id]);
  res.json({ success: true });
}));

router.post('/password/reset/request', asyncHandler(async (req, res) => {
  const input = z.object({ email: emailSchema }).parse(req.body);
  const result = await query(
    `SELECT id, email, role, account_state, host_approved_at FROM users
      WHERE email_normalized = $1 AND (account_state = 'active' OR (account_state = 'invited' AND role = 'host' AND host_approved_at IS NOT NULL))`,
    [input.email.toLowerCase()],
  );
  let delivery;
  if (result.rowCount) {
    const user = result.rows[0];
    // An approved host who has not activated their invited account receives the
    // host_activation code through the same Forgot Password screen as guests.
    const purpose = user.role === 'host' && user.account_state === 'invited' ? 'host_activation' : 'password_reset';
    delivery = await issueEmailCode({ userId: user.id, email: user.email, purpose });
  }
  res.json({ success: true, message: 'If an eligible account exists, a password reset or host activation code has been sent.', ...(delivery?.developmentCode ? { developmentCode: delivery.developmentCode } : {}) });
}));

router.post('/password/reset/confirm', asyncHandler(async (req, res) => {
  const input = z.object({ email: emailSchema, code: z.string().regex(/^\d{6}$/), newPassword: passwordSchema }).parse(req.body);
  const accountResult = await query(
    `SELECT id, role, account_state, host_approved_at FROM users WHERE email_normalized = $1`,
    [input.email.toLowerCase()],
  );
  const account = accountResult.rows[0];
  const activateInvitedHost = account?.role === 'host' && account.account_state === 'invited' && Boolean(account.host_approved_at);
  const purpose = activateInvitedHost ? 'host_activation' : 'password_reset';
  const newHash = await bcrypt.hash(input.newPassword, 12);
  const resetResult = await withTransaction(async (client) => {
    const validCode = await consumeEmailCode(client, input.email.toLowerCase(), purpose, input.code);
    if (!validCode) return { invalidCode: true };
    const updated = await client.query(
      `UPDATE users SET password_hash = $2, must_change_password = false,
          email_verified_at = COALESCE(email_verified_at, now()),
          account_state = CASE WHEN $3::boolean THEN 'active'::account_state ELSE account_state END
        WHERE email_normalized = $1 RETURNING id`,
      [input.email.toLowerCase(), newHash, activateInvitedHost],
    );
    if (!updated.rowCount) throw new ApiError(404, 'Account not found.', 'USER_NOT_FOUND');
    await client.query('UPDATE refresh_tokens SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL', [updated.rows[0].id]);
    return { completed: true };
  });
  if (resetResult.invalidCode) throw new ApiError(400, 'The code is invalid, expired, or has reached its attempt limit. Request a new code.', 'INVALID_CODE');
  res.json({ success: true, message: activateInvitedHost ? 'Host account activated. Sign in with your new password.' : 'Password updated. Sign in with your new password.' });
}));

router.post('/host/activate', asyncHandler(async (req, res) => {
  const input = z.object({ email: emailSchema, code: z.string().regex(/^\d{6}$/), newPassword: passwordSchema }).parse(req.body);
  const passwordHash = await bcrypt.hash(input.newPassword, 12);
  const activation = await withTransaction(async (client) => {
    const validCode = await consumeEmailCode(client, input.email.toLowerCase(), 'host_activation', input.code);
    if (!validCode) return { invalidCode: true };
    const result = await client.query(
      `UPDATE users SET password_hash = $2, must_change_password = false, email_verified_at = COALESCE(email_verified_at, now()), account_state = 'active'
        WHERE email_normalized = $1 AND role = 'host' AND host_approved_at IS NOT NULL
        RETURNING id, full_name, email, phone, role, email_verified_at, host_approved_at, avatar_url, must_change_password`,
      [input.email.toLowerCase(), passwordHash],
    );
    if (!result.rowCount) throw new ApiError(404, 'Approved host invitation not found.', 'HOST_INVITE_NOT_FOUND');
    return { user: result.rows[0] };
  });
  if (activation.invalidCode) throw new ApiError(400, 'The code is invalid, expired, or has reached its attempt limit. Request a new code.', 'INVALID_CODE');
  res.json({ success: true, ...(await createSession(activation.user, req)) });
}));

router.post('/password/change/request', authRequired, asyncHandler(async (req, res) => {
  const delivery = await issueEmailCode({ userId: req.user.id, email: req.user.email, purpose: 'change_password' });
  res.json({ success: true, message: 'A verification code has been sent to your account email.', ...(delivery.developmentCode ? { developmentCode: delivery.developmentCode } : {}) });
}));

router.post('/password/change/confirm', authRequired, asyncHandler(async (req, res) => {
  const input = z.object({ code: z.string().regex(/^\d{6}$/), newPassword: passwordSchema }).parse(req.body);
  const passwordHash = await bcrypt.hash(input.newPassword, 12);
  const changeResult = await withTransaction(async (client) => {
    const validCode = await consumeEmailCode(client, req.user.email, 'change_password', input.code);
    if (!validCode) return { invalidCode: true };
    await client.query('UPDATE users SET password_hash = $2 WHERE id = $1', [req.user.id, passwordHash]);
    await client.query('UPDATE refresh_tokens SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL', [req.user.id]);
    return { completed: true };
  });
  if (changeResult.invalidCode) throw new ApiError(400, 'The code is invalid, expired, or has reached its attempt limit. Request a new code.', 'INVALID_CODE');
  res.json({ success: true, message: 'Password updated. Sign in again with the new password.' });
}));

router.get('/me', authRequired, asyncHandler(async (req, res) => res.json({ success: true, user: publicUser(req.user) })));

router.patch('/me', authRequired, asyncHandler(async (req, res) => {
  const input = z.object({ name: z.string().trim().min(2).max(140).optional(), phone: z.string().trim().max(30).nullable().optional(), avatarUrl: z.string().url().max(1000).nullable().optional(), dateOfBirth: z.string().date().nullable().optional() }).strict().parse(req.body);
  const updated = await query(
    `UPDATE users SET full_name = COALESCE($2, full_name), phone = CASE WHEN $3::boolean THEN $4 ELSE phone END,
       avatar_url = CASE WHEN $5::boolean THEN $6 ELSE avatar_url END, date_of_birth = CASE WHEN $7::boolean THEN $8::date ELSE date_of_birth END
     WHERE id = $1 RETURNING id, full_name, email, phone, role, email_verified_at, host_approved_at, avatar_url, must_change_password`,
    [req.user.id, input.name || null, Object.prototype.hasOwnProperty.call(input, 'phone'), input.phone ?? null, Object.prototype.hasOwnProperty.call(input, 'avatarUrl'), input.avatarUrl ?? null, Object.prototype.hasOwnProperty.call(input, 'dateOfBirth'), input.dateOfBirth ?? null],
  );
  res.json({ success: true, user: publicUser(updated.rows[0]) });
}));

module.exports = router;
