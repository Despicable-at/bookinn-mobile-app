const fs = require('node:fs');
const path = require('node:path');
const { Pool } = require('pg');
const { env } = require('../config/env');

function resolveCertificatePath(configuredPath) {
  if (path.isAbsolute(configuredPath)) return configuredPath;

  // Vercel Functions commonly execute with process.cwd() at /var/task,
  // while this monorepo's backend source and certificate live under
  // /var/task/backend. Resolve from this module first, then fall back to cwd
  // for deployment layouts and local environments where the file is there.
  const candidates = [
    path.resolve(__dirname, '../../', configuredPath),
    path.resolve(process.cwd(), configuredPath),
  ];

  return candidates.find((candidate) => fs.existsSync(candidate)) || candidates[0];
}

function buildSslConfig() {
  if (!env.databaseSsl) return undefined;

  if (!env.databaseSslCaPath) {
    throw new Error('DATABASE_SSL_CA is required when DATABASE_SSL=true.');
  }

  let ca;
  const encodedCertificate = String(process.env.DATABASE_SSL_CA_BASE64 || '').replace(/\s/g, '');

  // On Vercel, additional non-code files may not be present in the function
  // bundle even when they exist in the Git repository. Supplying the public
  // Supabase root CA as a Base64 environment variable avoids that packaging
  // dependency. The certificate is still verified by Node/PostgreSQL.
  if (encodedCertificate) {
    const isValidBase64 = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(encodedCertificate);
    if (!isValidBase64) {
      throw new Error('DATABASE_SSL_CA_BASE64 must be a valid Base64-encoded PEM certificate.');
    }

    ca = Buffer.from(encodedCertificate, 'base64').toString('utf8');
  } else {
    const certificatePath = resolveCertificatePath(env.databaseSslCaPath);
    if (!fs.existsSync(certificatePath)) {
      const tried = path.isAbsolute(env.databaseSslCaPath)
        ? certificatePath
        : [
            path.resolve(__dirname, '../../', env.databaseSslCaPath),
            path.resolve(process.cwd(), env.databaseSslCaPath),
          ].join(', ');
      throw new Error(
        `Supabase SSL certificate not found. Set DATABASE_SSL_CA_BASE64 in Vercel, or make DATABASE_SSL_CA available at one of: ${tried}`
      );
    }

    ca = fs.readFileSync(certificatePath, 'utf8');
  }

  if (!ca.includes('-----BEGIN CERTIFICATE-----') || !ca.includes('-----END CERTIFICATE-----')) {
    throw new Error('The Supabase SSL CA configuration must contain a valid PEM certificate.');
  }

  return {
    ca,
    rejectUnauthorized: true,
  };
}

// Supabase's shared pooler can close idle TCP sessions. Keep the pool small,
// use TCP keep-alives, and discard clients that report a socket error.
const isVercel = process.env.VERCEL === '1';
const requestedPoolMax = Number(env.dbPoolMax) || 3;
const pool = new Pool({
  connectionString: env.databaseUrl,
  // Each serverless instance gets one connection; transaction pooling
  // multiplexes these short-lived clients across the Supabase pooler.
  max: isVercel ? 1 : Math.max(1, Math.min(requestedPoolMax, 5)),
  idleTimeoutMillis: isVercel ? 10_000 : 15_000,
  connectionTimeoutMillis: 15_000,
  keepAlive: true,
  keepAliveInitialDelayMillis: 10_000,
  allowExitOnIdle: isVercel,
  ssl: buildSslConfig(),
  application_name: isVercel ? 'bookinn-api-vercel' : 'bookinn-api',
});

// pg-pool emits this for unexpected errors on idle clients. Keep the
// listener installed so a stale Supabase socket cannot become an unhandled
// EventEmitter 'error' and terminate the Express process.
pool.on('error', (error) => {
  console.error('[db] Idle PostgreSQL client was dropped:', error.code || error.message);
});

async function query(text, params) {
  return pool.query(text, params);
}

async function withTransaction(work) {
  const client = await pool.connect();
  let transactionStarted = false;
  let connectionError = null;

  // Also observe a checked-out client. A connection reset during a
  // transaction must reject the current operation and discard that client.
  const onClientError = (error) => {
    connectionError = error;
    console.error('[db] Checked-out PostgreSQL client failed:', error.code || error.message);
  };
  client.on('error', onClientError);

  try {
    await client.query('BEGIN');
    transactionStarted = true;

    const result = await work(client);

    await client.query('COMMIT');
    transactionStarted = false;
    return result;
  } catch (error) {
    // Do not attempt ROLLBACK on a socket that has already been reset.
    if (transactionStarted && !connectionError) {
      try {
        await client.query('ROLLBACK');
      } catch (rollbackError) {
        connectionError = rollbackError;
        console.error('[db] Transaction rollback failed; discarding client:', rollbackError.code || rollbackError.message);
      }
    }
    throw error;
  } finally {
    client.removeListener('error', onClientError);
    // Passing an error tells pg-pool not to return a damaged client to the
    // idle pool. A later request can establish a fresh database connection.
    if (connectionError) client.release(connectionError);
    else client.release();
  }
}

module.exports = { pool, query, withTransaction };
