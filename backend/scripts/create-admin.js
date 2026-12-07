require('dotenv').config();
const bcrypt = require('bcryptjs');
// Reuse the shared database pool so the Supabase CA certificate and TLS
// verification settings from src/db/pool.js are applied to this script too.
const { pool } = require('../src/db/pool');

async function main() {
  const required = ['DATABASE_URL', 'ADMIN_NAME', 'ADMIN_EMAIL', 'ADMIN_PASSWORD'];
  const missing = required.filter((key) => !process.env[key]);
  if (missing.length) {
    throw new Error(`Set these variables in backend/.env first: ${missing.join(', ')}`);
  }
  if (process.env.ADMIN_PASSWORD.length < 14) {
    throw new Error('ADMIN_PASSWORD must be at least 14 characters.');
  }

  try {
    const email = process.env.ADMIN_EMAIL.trim().toLowerCase();
    const existing = await pool.query(
      'SELECT id, role FROM users WHERE email_normalized = $1',
      [email],
    );
    const passwordHash = await bcrypt.hash(process.env.ADMIN_PASSWORD, 12);

    if (existing.rowCount) {
      if (existing.rows[0].role !== 'admin') {
        throw new Error('That email already belongs to a non-admin account. Use a separate email for the platform administrator.');
      }
      await pool.query(
        `UPDATE users
         SET full_name = $2,
             password_hash = $3,
             account_state = 'active',
             email_verified_at = COALESCE(email_verified_at, now()),
             must_change_password = false
         WHERE id = $1`,
        [existing.rows[0].id, process.env.ADMIN_NAME, passwordHash],
      );
      console.log(`Updated BookInn administrator: ${email}`);
    } else {
      await pool.query(
        `INSERT INTO users (full_name, email, password_hash, role, account_state, email_verified_at)
         VALUES ($1, $2, $3, 'admin', 'active', now())`,
        [process.env.ADMIN_NAME, email, passwordHash],
      );
      console.log(`Created BookInn administrator: ${email}`);
    }
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
