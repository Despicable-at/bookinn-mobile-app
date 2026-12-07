const crypto = require('node:crypto');
const { env } = require('../config/env');

function randomToken(bytes = 48) {
  return crypto.randomBytes(bytes).toString('base64url');
}

function hashToken(value) {
  return crypto.createHmac('sha256', env.tokenHashSecret || 'local-only-unsafe-secret').update(String(value)).digest('hex');
}

function generateEmailCode() {
  return String(crypto.randomInt(100000, 1000000));
}

function safeEqualText(a, b) {
  const aa = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  return aa.length === bb.length && crypto.timingSafeEqual(aa, bb);
}

function encryptSensitive(value) {
  if (!env.payoutEncryptionKey || !/^[a-f0-9]{64}$/i.test(env.payoutEncryptionKey)) {
    throw new Error('PAYOUT_ENCRYPTION_KEY must be configured as 64 hexadecimal characters before saving payout details.');
  }
  const key = Buffer.from(env.payoutEncryptionKey, 'hex');
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(String(value), 'utf8'), cipher.final()]);
  return `${iv.toString('hex')}.${cipher.getAuthTag().toString('hex')}.${encrypted.toString('hex')}`;
}

function decryptSensitive(value) {
  if (!env.payoutEncryptionKey || !/^[a-f0-9]{64}$/i.test(env.payoutEncryptionKey)) throw new Error('Payout encryption is not configured.');
  const [ivHex, tagHex, dataHex] = String(value).split('.');
  const decipher = crypto.createDecipheriv('aes-256-gcm', Buffer.from(env.payoutEncryptionKey, 'hex'), Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  return Buffer.concat([decipher.update(Buffer.from(dataHex, 'hex')), decipher.final()]).toString('utf8');
}

module.exports = { randomToken, hashToken, generateEmailCode, safeEqualText, encryptSensitive, decryptSensitive };
