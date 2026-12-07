const dotenv = require('dotenv');
dotenv.config();

function required(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT || 4000),
  apiBaseUrl: process.env.API_BASE_URL || `http://localhost:${process.env.PORT || 4000}`,
  appOrigins: (process.env.APP_ORIGINS || 'http://localhost:8081,http://localhost:19006').split(',').map((s) => s.trim()).filter(Boolean),
  databaseUrl: process.env.DATABASE_URL,
  databaseSsl: process.env.DATABASE_SSL === 'true',
  databaseSslCaPath: process.env.DATABASE_SSL_CA || '',
  supabaseUrl: process.env.SUPABASE_URL,
  supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY,
  supabaseStorageBucket: process.env.SUPABASE_STORAGE_BUCKET || 'bookinn-media',
  nominatimUserAgent: process.env.NOMINATIM_USER_AGENT || 'BookInnMobile/1.0',
  nominatimContactEmail: process.env.NOMINATIM_CONTACT_EMAIL || '',
  pushNotificationsEnabled: process.env.PUSH_NOTIFICATIONS_ENABLED === 'true',
  paymentMode: process.env.PAYMENT_MODE || 'disabled',
  emailMode: process.env.EMAIL_MODE || 'console',
  dbPoolMax: Number(process.env.DB_POOL_MAX || 10),
  jwtAccessSecret: process.env.JWT_ACCESS_SECRET,
  jwtRefreshSecret: process.env.JWT_REFRESH_SECRET,
  tokenHashSecret: process.env.TOKEN_HASH_SECRET,
  jwtAccessTtl: process.env.JWT_ACCESS_TTL || '15m',
  refreshTokenDays: Number(process.env.REFRESH_TOKEN_DAYS || 30),
  brevoApiKey: process.env.BREVO_API_KEY,
  emailFromName: process.env.EMAIL_FROM_NAME || 'BookInn',
  emailFromAddress: process.env.EMAIL_FROM_ADDRESS,
  paystackSecretKey: process.env.PAYSTACK_SECRET_KEY,
  paystackWebhookSecret: process.env.PAYSTACK_WEBHOOK_SECRET,
  paystackCallbackUrl: process.env.PAYSTACK_CALLBACK_URL,
  paystackCurrency: process.env.PAYSTACK_CURRENCY || 'GHS',
  payoutEncryptionKey: process.env.PAYOUT_ENCRYPTION_KEY,
  expoAccessToken: process.env.EXPO_ACCESS_TOKEN,
  bookingHoldMinutes: Number(process.env.BOOKING_HOLD_MINUTES || 20),
  bookingFeePercent: Number(process.env.BOOKING_FEE_PERCENT || 0),
  cancelHoursBeforeCheckin: Number(process.env.CANCEL_HOURS_BEFORE_CHECKIN || 24),
};

function validateRuntimeConfig() {
  const missing = ['JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET', 'TOKEN_HASH_SECRET'].filter((key) => !process.env[key]);
  if (missing.length) throw new Error(`Missing security configuration: ${missing.join(', ')}. Copy .env.example to .env and generate unique secrets.`);
  if (env.jwtAccessSecret.length < 32 || env.jwtRefreshSecret.length < 32 || env.tokenHashSecret.length < 32) {
    throw new Error('JWT_ACCESS_SECRET, JWT_REFRESH_SECRET and TOKEN_HASH_SECRET must each be at least 32 characters.');
  }
  if (!env.databaseUrl) throw new Error('DATABASE_URL is required.');
  if (env.databaseSsl && !env.databaseSslCaPath) {
    throw new Error('DATABASE_SSL_CA is required when DATABASE_SSL=true. Download the Supabase root certificate and set its relative path.');
  }
}

module.exports = { env, required, validateRuntimeConfig };
