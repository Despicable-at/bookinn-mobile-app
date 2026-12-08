const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const rateLimit = require('express-rate-limit');
const { env, validateRuntimeConfig } = require('./config/env');

// Vercel auto-detects src/app.js as the Express entrypoint. Validate the
// required production settings before loading route modules that create the
// PostgreSQL pool. Local startup validation remains in src/server.js.
if (process.env.VERCEL === '1') {
  validateRuntimeConfig();
}
const { ApiError } = require('./utils/errors');

const authRoutes = require('./routes/auth');
const applicationRoutes = require('./routes/applications');
const propertyRoutes = require('./routes/properties');
const bookingRoutes = require('./routes/bookings');
const { router: paymentRoutes, webhookRouter } = require('./routes/payments');
const accountRoutes = require('./routes/account');
const reviewRoutes = require('./routes/reviews');
const messagingRoutes = require('./routes/messaging');
const hostRoutes = require('./routes/host');
const adminRoutes = require('./routes/admin');
const integrationRoutes = require('./routes/integrations');

function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', process.env.TRUST_PROXY === 'true' ? 1 : false);
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(compression());
  app.use(cors({
    origin(origin, callback) {
      // Native iOS/Android requests commonly omit Origin. Browser origins must be allow-listed.
      if (!origin || env.appOrigins.includes('*') || env.appOrigins.includes(origin)) return callback(null, true);
      return callback(new ApiError(403, 'This application origin is not allowed by the API.', 'ORIGIN_NOT_ALLOWED'));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id'],
  }));

  app.get('/health', (_req, res) => res.json({ success: true, service: 'bookinn-api', status: 'ok', timestamp: new Date().toISOString() }));

  // Paystack webhook route is mounted before express.json() so its signature is checked against raw bytes.
  app.use('/api/v1/webhooks', webhookRouter);
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: false, limit: '100kb' }));

  const generalLimiter = rateLimit({ windowMs: 60_000, limit: 180, standardHeaders: 'draft-8', legacyHeaders: false });
  const authLimiter = rateLimit({ windowMs: 15 * 60_000, limit: 30, standardHeaders: 'draft-8', legacyHeaders: false, message: { success: false, error: { code: 'AUTH_RATE_LIMIT', message: 'Too many authentication attempts. Please try again later.' } } });
  const applicationLimiter = rateLimit({ windowMs: 60 * 60_000, limit: 8, standardHeaders: 'draft-8', legacyHeaders: false });
  app.use('/api/v1', generalLimiter);
  app.use('/api/v1/auth', authLimiter);
  app.use('/api/v1/host-applications', applicationLimiter);

  app.get('/api/v1/health', (_req, res) => res.json({ success: true, service: 'bookinn-api', version: 'v1', timestamp: new Date().toISOString() }));
  app.use('/api/v1/auth', authRoutes);
  app.use('/api/v1/host-applications', applicationRoutes);
  app.use('/api/v1/properties', propertyRoutes);
  app.use('/api/v1/bookings', bookingRoutes);
  app.use('/api/v1/payments', paymentRoutes);
  app.use('/api/v1/account', accountRoutes);
  app.use('/api/v1/reviews', reviewRoutes);
  app.use('/api/v1/messages', messagingRoutes);
  app.use('/api/v1/host', hostRoutes);
  app.use('/api/v1/admin', adminRoutes);
  app.use('/api/v1/integrations', integrationRoutes);

  app.use((_req, _res, next) => next(new ApiError(404, 'The requested API route does not exist.', 'ROUTE_NOT_FOUND')));
  app.use((error, _req, res, _next) => {
    if (error?.name === 'MulterError') {
      const maxImageSize = process.env.VERCEL === '1' ? '4 MB' : '5 MB';
      return res.status(400).json({ success: false, error: { code: error.code || 'UPLOAD_ERROR', message: error.code === 'LIMIT_FILE_SIZE' ? `Images must be ${maxImageSize} or smaller.` : 'The image upload could not be processed.' } });
    }
    if (error?.name === 'ZodError') {
      return res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Please check the submitted fields.', details: error.issues?.map((issue) => ({ path: issue.path.join('.'), message: issue.message })) || [] } });
    }
    const status = Number(error.status) || 500;
    if (status >= 500) console.error('[api] unhandled error:', error.stack || error.message);
    return res.status(status).json({ success: false, error: { code: error.code || 'INTERNAL_SERVER_ERROR', message: status >= 500 && env.nodeEnv === 'production' ? 'An unexpected server error occurred.' : error.message || 'An unexpected error occurred.', ...(error.details ? { details: error.details } : {}) } });
  });
  return app;
}

// Export the Express instance itself. Vercel requires the detected Express
// entrypoint to export the app as its default CommonJS export.
const app = createApp();
module.exports = app;
