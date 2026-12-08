const { query } = require('../db/pool');
const { env } = require('../config/env');

const EXPO_PUSH_BATCH_SIZE = 100;

async function createNotification(userId, category, title, body, data = {}) {
  const result = await query(
    `INSERT INTO notifications (user_id, category, title, body, data)
     VALUES ($1, $2, $3, $4, $5::jsonb) RETURNING *`,
    [userId, category, title, body, JSON.stringify(data)],
  );
  const notification = result.rows[0];

  // Persist the in-app notification synchronously. Push delivery must not hold
  // up message, booking or payment actions.
  void sendPushToUser(userId, title, body, {
    ...data,
    category,
    notificationId: notification.id,
  }).catch((error) => {
    console.error('[push] delivery failed:', error.message);
  });

  return notification;
}

async function sendExpoPushBatch(messages) {
  const response = await fetch('https://exp.host/--/api/v2/push/send', {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Accept-encoding': 'gzip, deflate',
      'Content-Type': 'application/json',
      ...(env.expoAccessToken ? { Authorization: `Bearer ${env.expoAccessToken}` } : {}),
    },
    body: JSON.stringify(messages),
  });

  if (!response.ok) {
    throw new Error(`Expo Push Service returned HTTP ${response.status}`);
  }

  const payload = await response.json();
  const tickets = Array.isArray(payload.data) ? payload.data : [payload.data];
  const invalidTokens = tickets
    .map((ticket, index) => ticket?.details?.error === 'DeviceNotRegistered' ? messages[index]?.to : null)
    .filter(Boolean);

  if (invalidTokens.length) {
    await query(
      'UPDATE push_devices SET is_active = false WHERE expo_push_token = ANY($1::text[])',
      [invalidTokens],
    );
  }

  const ticketErrors = tickets.filter((ticket) => ticket?.status === 'error');
  if (ticketErrors.length) {
    // DeviceNotRegistered tokens have already been disabled. Report other
    // provider errors without logging device tokens or user data.
    const otherErrors = ticketErrors.filter((ticket) => ticket?.details?.error !== 'DeviceNotRegistered');
    if (otherErrors.length) {
      console.warn(`[push] Expo returned ${otherErrors.length} ticket error(s).`);
    }
  }

  return tickets;
}

async function sendPushToUser(userId, title, body, data = {}) {
  if (!env.pushNotificationsEnabled) return { skipped: true, reason: 'push_disabled' };

  const result = await query(
    'SELECT expo_push_token FROM push_devices WHERE user_id = $1 AND is_active = true',
    [userId],
  );
  if (!result.rows.length) return { skipped: true, reason: 'no_registered_devices' };

  const isMessage = data.category === 'new_message';
  const messages = result.rows.map((row) => ({
    to: row.expo_push_token,
    sound: 'default',
    title,
    body,
    data,
    priority: 'high',
    ttl: 60 * 60 * 24,
    ...(isMessage ? { channelId: 'bookinn-messages' } : { channelId: 'bookinn-updates' }),
  }));

  const allTickets = [];
  for (let offset = 0; offset < messages.length; offset += EXPO_PUSH_BATCH_SIZE) {
    const chunk = messages.slice(offset, offset + EXPO_PUSH_BATCH_SIZE);
    const tickets = await sendExpoPushBatch(chunk);
    allTickets.push(...tickets);
  }

  return { sent: allTickets.filter((ticket) => ticket?.status === 'ok').length, tickets: allTickets };
}

module.exports = { createNotification, sendPushToUser };
