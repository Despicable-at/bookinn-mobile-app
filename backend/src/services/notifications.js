const { query } = require('../db/pool');
const { env } = require('../config/env');

async function createNotification(userId, category, title, body, data = {}) {
  const result = await query(
    `INSERT INTO notifications (user_id, category, title, body, data)
     VALUES ($1, $2, $3, $4, $5::jsonb) RETURNING *`,
    [userId, category, title, body, JSON.stringify(data)],
  );
  // Persist notifications synchronously; push delivery must not hold up booking/payment webhooks.
  void sendPushToUser(userId, title, body, data).catch((error) => console.error('[push] delivery failed:', error.message));
  return result.rows[0];
}

async function sendPushToUser(userId, title, body, data = {}) {
  if (!env.pushNotificationsEnabled) return;
  const result = await query('SELECT expo_push_token FROM push_devices WHERE user_id = $1 AND is_active = true', [userId]);
  if (!result.rows.length) return;
  const messages = result.rows.map((row) => ({ to: row.expo_push_token, sound: 'default', title, body, data }));
  const response = await fetch('https://exp.host/--/api/v2/push/send', {
    method: 'POST',
    headers: {
      Accept: 'application/json', 'Accept-encoding': 'gzip, deflate', 'Content-Type': 'application/json',
      ...(env.expoAccessToken ? { Authorization: `Bearer ${env.expoAccessToken}` } : {}),
    },
    body: JSON.stringify(messages),
  });
  if (!response.ok) throw new Error(`Expo push returned HTTP ${response.status}`);
  const payload = await response.json();
  const tickets = Array.isArray(payload.data) ? payload.data : [payload.data];
  const invalidTokens = tickets.map((ticket, index) => ticket?.details?.error === 'DeviceNotRegistered' ? messages[index].to : null).filter(Boolean);
  if (invalidTokens.length) await query('UPDATE push_devices SET is_active = false WHERE expo_push_token = ANY($1::text[])', [invalidTokens]);
}

module.exports = { createNotification, sendPushToUser };
