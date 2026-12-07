const { query, withTransaction } = require('../db/pool');
const { sendPushToUser } = require('./notifications');

async function expireBookingHolds() {
  const expired = await withTransaction(async (client) => {
    const rows = await client.query(
      `UPDATE bookings SET status = 'expired'
        WHERE status = 'pending_payment' AND hold_expires_at IS NOT NULL AND hold_expires_at <= now()
        RETURNING id`,
    );
    if (rows.rowCount) {
      await client.query(
        `UPDATE payments SET status = 'abandoned', failed_at = COALESCE(failed_at, now())
          WHERE booking_id = ANY($1::uuid[]) AND status IN ('initialized','pending')`,
        [rows.rows.map((row) => row.id)],
      );
    }
    return rows.rows;
  });
  return expired.length;
}

async function completeDepartedStays() {
  const completed = await query(
    `UPDATE bookings SET status = 'completed', completed_at = COALESCE(completed_at, now())
      WHERE status IN ('confirmed','checked_in') AND check_out <= CURRENT_DATE
      RETURNING id, guest_id, booking_reference, property_name_snapshot`,
  );
  for (const booking of completed.rows) {
    const inserted = await query(
      `INSERT INTO notifications (user_id, category, title, body, data)
       SELECT $1, 'review_reminder', 'How was your stay?', $2, $3::jsonb
       WHERE NOT EXISTS (
         SELECT 1 FROM notifications WHERE user_id = $1 AND category = 'review_reminder' AND data->>'bookingId' = $4
       ) RETURNING user_id, title, body, data`,
      [booking.guest_id, `Your stay at ${booking.property_name_snapshot} has ended. You can now leave a review.`, JSON.stringify({ bookingId: booking.id, bookingReference: booking.booking_reference }), booking.id],
    );
    if (inserted.rowCount) await sendPushToUser(inserted.rows[0].user_id, inserted.rows[0].title, inserted.rows[0].body, inserted.rows[0].data).catch((error) => console.error('[push] review reminder failed:', error.message));
  }
  return completed.rowCount;
}

async function runMaintenance() {
  const [expired, completed] = await Promise.all([expireBookingHolds(), completeDepartedStays()]);
  if (expired || completed) console.info(`[maintenance] expired ${expired} booking holds; completed ${completed} stays`);
}

function startMaintenance() {
  runMaintenance().catch((error) => console.error('[maintenance] failed:', error.message));
  const timer = setInterval(() => runMaintenance().catch((error) => console.error('[maintenance] failed:', error.message)), 60_000);
  timer.unref();
  return () => clearInterval(timer);
}

module.exports = { runMaintenance, startMaintenance, expireBookingHolds, completeDepartedStays };
