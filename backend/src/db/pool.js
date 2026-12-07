const fs = require('node:fs');
const path = require('node:path');
const { Pool } = require('pg');
const { env } = require('../config/env');

function buildSslConfig() {
  if (!env.databaseSsl) return undefined;

  if (!env.databaseSslCaPath) {
    throw new Error('DATABASE_SSL_CA is required when DATABASE_SSL=true.');
  }

  const certificatePath = path.resolve(process.cwd(), env.databaseSslCaPath);
  if (!fs.existsSync(certificatePath)) {
    throw new Error(`Supabase SSL certificate not found: ${certificatePath}`);
  }

  const ca = fs.readFileSync(certificatePath, 'utf8');
  if (!ca.includes('-----BEGIN CERTIFICATE-----')) {
    throw new Error(`The file configured by DATABASE_SSL_CA is not a valid PEM certificate: ${certificatePath}`);
  }

  return {
    ca,
    rejectUnauthorized: true,
  };
}

const pool = new Pool({
  connectionString: env.databaseUrl,
  max: env.dbPoolMax,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 8_000,
  ssl: buildSslConfig(),
  application_name: 'bookinn-api',
});

pool.on('error', (error) => {
  console.error('[db] Unexpected idle-client error:', error.message);
});

async function query(text, params) {
  return pool.query(text, params);
}

async function withTransaction(work) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

module.exports = { pool, query, withTransaction };
