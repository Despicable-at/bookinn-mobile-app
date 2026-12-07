const fs = require('node:fs/promises');
const path = require('node:path');
const { pool } = require('./pool');

async function main() {
  await pool.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
    id bigserial PRIMARY KEY, filename text NOT NULL UNIQUE, checksum text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now()
  )`);
  const dir = path.join(__dirname, '../../db/migrations');
  const files = (await fs.readdir(dir)).filter((name) => name.endsWith('.sql')).sort();
  for (const filename of files) {
    const sql = await fs.readFile(path.join(dir, filename), 'utf8');
    const checksum = require('node:crypto').createHash('sha256').update(sql).digest('hex');
    const existing = await pool.query('SELECT checksum FROM schema_migrations WHERE filename = $1', [filename]);
    if (existing.rowCount) {
      if (existing.rows[0].checksum !== checksum) throw new Error(`Migration ${filename} changed after it was applied. Create a new migration instead.`);
      console.log(`skip ${filename}`);
      continue;
    }
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(sql);
      await client.query('INSERT INTO schema_migrations (filename, checksum) VALUES ($1, $2)', [filename, checksum]);
      await client.query('COMMIT');
      console.log(`applied ${filename}`);
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally { client.release(); }
  }
  console.log('Database migrations complete.');
}

main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(() => pool.end());
