const { query } = require('../db/pool');
const { generateEmailCode, hashToken } = require('../utils/crypto');
const { sendCodeEmail } = require('./email');

async function issueHostActivation(userId) {
  const result = await query('SELECT email FROM users WHERE id = $1 AND role = \'host\' AND host_approved_at IS NOT NULL', [userId]);
  const user = result.rows[0];
  if (!user) return null;
  const code = generateEmailCode();
  await query(`UPDATE email_verification_codes SET consumed_at = now() WHERE email = $1 AND purpose = 'host_activation' AND consumed_at IS NULL`, [user.email]);
  await query(
    `INSERT INTO email_verification_codes (user_id, email, purpose, code_hash, expires_at)
     VALUES ($1, $2, 'host_activation', $3, now() + interval '24 hours')`,
    [userId, user.email, hashToken(code)],
  );
  return sendCodeEmail(user.email, code, 'host_activation');
}

module.exports = { issueHostActivation };
