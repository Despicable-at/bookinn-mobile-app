const jwt = require('jsonwebtoken');
const { env } = require('../config/env');
const { query } = require('../db/pool');
const { ApiError, asyncHandler } = require('../utils/errors');

const authRequired = asyncHandler(async (req, _res, next) => {
  const header = req.get('authorization') || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) throw new ApiError(401, 'Sign in to continue.', 'AUTH_REQUIRED');
  let payload;
  try {
    payload = jwt.verify(token, env.jwtAccessSecret, { issuer: 'bookinn-api', audience: 'bookinn-mobile' });
  } catch {
    throw new ApiError(401, 'Your session has expired. Please sign in again.', 'INVALID_ACCESS_TOKEN');
  }
  const result = await query(
    `SELECT id, full_name, email, phone, role, account_state, email_verified_at, host_approved_at,
            must_change_password, avatar_url
       FROM users WHERE id = $1`,
    [payload.sub],
  );
  const user = result.rows[0];
  if (!user || user.account_state !== 'active') throw new ApiError(401, 'This account is unavailable.', 'ACCOUNT_UNAVAILABLE');
  if (!user.email_verified_at) throw new ApiError(403, 'Verify your email address to continue.', 'EMAIL_NOT_VERIFIED');
  if (user.must_change_password) throw new ApiError(403, 'Set a new password before continuing.', 'PASSWORD_CHANGE_REQUIRED');
  req.user = user;
  next();
});

function requireRole(...roles) {
  return (req, _res, next) => {
    if (!req.user || !roles.includes(req.user.role)) return next(new ApiError(403, 'You do not have permission to perform this action.', 'FORBIDDEN'));
    next();
  };
}

const requireHost = [authRequired, (req, _res, next) => {
  if (req.user.role !== 'host' || !req.user.host_approved_at) return next(new ApiError(403, 'Only approved hosts can access this feature.', 'HOST_ACCESS_REQUIRED'));
  next();
}];

const requireAdmin = [authRequired, requireRole('admin')];

module.exports = { authRequired, requireRole, requireHost, requireAdmin };
