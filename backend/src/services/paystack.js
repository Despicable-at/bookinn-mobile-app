const crypto = require('node:crypto');
const { env } = require('../config/env');
const { ApiError } = require('../utils/errors');

async function paystackRequest(path, { method = 'GET', body } = {}) {
  if (env.paymentMode !== 'paystack' || !env.paystackSecretKey) throw new ApiError(503, 'Online payments are disabled in the current no-cost setup. BookInn will enable a payment provider after the budget is approved.', 'PAYMENTS_DISABLED');
  const response = await fetch(`https://api.paystack.co${path}`, {
    method,
    headers: { Authorization: `Bearer ${env.paystackSecretKey}`, 'Content-Type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload.status === false) {
    throw new ApiError(502, payload.message || `Payment provider returned HTTP ${response.status}.`, 'PAYSTACK_ERROR');
  }
  return payload.data;
}

function verifyPaystackWebhook(rawBody, signatureHeader) {
  if (!Buffer.isBuffer(rawBody) || !signatureHeader) return false;
  if (env.paystackWebhookSecret) {
    const values = signatureHeader.split(',').map((part) => part.trim());
    const timestampPart = values.find((part) => part.startsWith('t='));
    const signatures = values.filter((part) => part.startsWith('v1=')).map((part) => part.slice(3));
    const timestamp = timestampPart ? Number(timestampPart.slice(2)) : NaN;
    if (Number.isFinite(timestamp) && Math.abs(Math.floor(Date.now() / 1000) - timestamp) <= 300 && signatures.length) {
      const expected = crypto.createHmac('sha512', env.paystackWebhookSecret).update(`${timestamp}.`).update(rawBody).digest('hex');
      if (signatures.some((value) => {
        const signature = value.slice(value.indexOf(':') + 1);
        return /^[0-9a-f]{128}$/i.test(signature) && crypto.timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(signature, 'hex'));
      })) return true;
    }
  }
  // Legacy Paystack signature remains supported during migration to webhook signing secrets.
  if (env.paystackSecretKey) {
    const expected = crypto.createHmac('sha512', env.paystackSecretKey).update(rawBody).digest();
    const supplied = String(signatureHeader).trim();
    if (/^[0-9a-f]{128}$/i.test(supplied)) return crypto.timingSafeEqual(expected, Buffer.from(supplied, 'hex'));
  }
  return false;
}

module.exports = { paystackRequest, verifyPaystackWebhook };
