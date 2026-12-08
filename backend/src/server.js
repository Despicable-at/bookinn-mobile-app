const { validateRuntimeConfig, env } = require('./config/env');
const { pool } = require('./db/pool');
const { createApp } = require('./app');
const { startMaintenance } = require('./services/maintenance');

// Vercel imports this module as an Express application. Do not open a
// permanent HTTP listener or start interval timers in a serverless function.
if (process.env.VERCEL === '1') {
  validateRuntimeConfig();
  module.exports = createApp();
} else {
  async function main() {
    validateRuntimeConfig();
    await pool.query('SELECT 1');

    const app = createApp();
    const server = app.listen(env.port, '0.0.0.0', () => {
      console.info(`[bookinn-api] listening on ${env.apiBaseUrl} (port ${env.port})`);
      console.info(`[bookinn-api] health: ${env.apiBaseUrl}/api/v1/health`);
    });

    const stopMaintenance = startMaintenance();
    const shutdown = (signal) => {
      console.info(`[bookinn-api] ${signal} received; shutting down`);
      stopMaintenance();
      server.close(async () => {
        await pool.end();
        process.exit(0);
      });
      setTimeout(() => process.exit(1), 10_000).unref();
    };

    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));
  }

  main().catch(async (error) => {
    console.error('[bookinn-api] startup failed:', error.stack || error.message);
    await pool.end().catch(() => {});
    process.exit(1);
  });
}
