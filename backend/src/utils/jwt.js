const jwt = require('jsonwebtoken');
const { env } = require('../config/env');
const { randomToken, hashToken } = require('./crypto');
const { query } = require('../db/pool');

function signAccessToken(user) {
  return jwt.sign({ sub: user.id, role: user.role, hostApproved: Boolean(user.host_approved_at || user.host_approved) }, env.jwtAccessSecret, {
    expiresIn: env.jwtAccessTtl,
    issuer: 'bookinn-api',
    audience: 'bookinn-mobile',
  });
}

async function createSession(user, req) {
  const accessToken = signAccessToken(user);
  const refreshToken = randomToken(64);
  const refreshExpires = new Date(Date.now() + env.refreshTokenDays * 86400000);
  await query(
    `INSERT INTO refresh_tokens (user_id, token_hash, expires_at, user_agent, ip_address)
     VALUES ($1, $2, $3, $4, $5)`,
    [user.id, hashToken(refreshToken), refreshExpires, req.get('user-agent') || null, req.ip || null],
  );
  return {
    accessToken,
    refreshToken,
    tokenType: 'Bearer',
    expiresIn: env.jwtAccessTtl,
    user: publicUser(user),
  };
}

function publicUser(user) {
  return {
    id: user.id,
    name: user.full_name,
    email: user.email,
    phone: user.phone || null,
    role: user.role,
    emailVerified: Boolean(user.email_verified_at),
    hostApproved: Boolean(user.host_approved_at),
    avatarUrl: user.avatar_url || null,
    mustChangePassword: Boolean(user.must_change_password),
  };
}

module.exports = { signAccessToken, createSession, publicUser };
