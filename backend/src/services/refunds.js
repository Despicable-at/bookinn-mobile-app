const { query, withTransaction } = require('../db/pool');
const { paystackRequest } = require('./paystack');
const { createNotification } = require('./notifications');

async function notifyPlatformAdmins(title, body, data = {}) {
  const admins = await query("SELECT id FROM users WHERE role = 'admin' AND account_state = 'active'");
  await Promise.all(admins.rows.map((admin) => createNotification(admin.id, 'payment_review', title, body, data).catch(() => {})));
}

async function applyProcessedRefund(client, refundId) {
  const result = await client.query(
    `SELECT r.id AS refund_id, r.payment_id, r.booking_id, p.amount AS payment_amount,
            b.host_id, b.total_amount, b.platform_fee, b.status AS booking_status
       FROM refunds r JOIN payments p ON p.id = r.payment_id
       JOIN bookings b ON b.id = r.booking_id
      WHERE r.id = $1 FOR UPDATE OF r, p, b`, [refundId],
  );
  const row = result.rows[0];
  if (!row) return null;
  await client.query("UPDATE refunds SET status = 'processed' WHERE id = $1", [refundId]);
  await client.query("UPDATE payments SET status = 'refunded' WHERE id = $1", [row.payment_id]);
  await client.query("UPDATE bookings SET status = 'refunded' WHERE id = $1 AND status IN ('pending_payment','expired','cancelled')", [row.booking_id]);

  // A confirmed booking was credited to the host ledger. Reverse that gross credit
  // and reverse the platform-fee debit exactly once when a cancellation is refunded.
  if (row.booking_status === 'cancelled') {
    await client.query(
      `INSERT INTO ledger_entries (host_id, booking_id, entry_type, amount, description)
       SELECT $1,$2,'refund_debit',$3,'Guest cancellation refund'
       WHERE EXISTS (SELECT 1 FROM ledger_entries WHERE booking_id = $2 AND entry_type = 'booking_credit')
       ON CONFLICT (booking_id) WHERE entry_type = 'refund_debit' DO NOTHING`,
      [row.host_id, row.booking_id, -Number(row.total_amount)],
    );
    if (Number(row.platform_fee) > 0) {
      await client.query(
        `INSERT INTO ledger_entries (host_id, booking_id, entry_type, amount, description)
         VALUES ($1,$2,'adjustment',$3,'Refund reversal of platform fee')
         ON CONFLICT (booking_id) WHERE entry_type = 'adjustment' AND description = 'Refund reversal of platform fee' DO NOTHING`,
        [row.host_id, row.booking_id, Number(row.platform_fee)],
      );
    }
  }
  return { bookingId: row.booking_id, hostId: row.host_id, paymentId: row.payment_id };
}

async function submitBookingRefund({ refund, payment, booking, reason }) {
  try {
    const providerRefund = await paystackRequest('/refund', { method: 'POST', body: {
      transaction: payment.reference,
      amount: Math.round(Number(refund.amount) * 100),
      currency: payment.currency,
      reference: refund.provider_reference,
      customer_note: 'Your BookInn booking was cancelled within the permitted cancellation window. Your refund has been initiated.',
      merchant_note: reason,
    } });
    const providerStatus = String(providerRefund.status || 'pending').toLowerCase();
    const processed = ['processed', 'success'].includes(providerStatus);
    if (processed) {
      await withTransaction(async (client) => { await applyProcessedRefund(client, refund.id); });
    } else {
      const state = providerStatus === 'failed' ? 'manual_review' : 'processing';
      await query('UPDATE refunds SET status = $2 WHERE id = $1', [refund.id, state]);
      if (state === 'manual_review') await notifyPlatformAdmins(
        'Booking refund needs manual review',
        `Paystack returned a failed refund state for booking ${booking.booking_reference}. Review payment ${payment.reference}.`,
        { bookingId: booking.id, refundId: refund.id },
      );
    }
    await Promise.all([
      createNotification(booking.guest_id, 'refund_update', 'Booking refund update', `Your booking ${booking.booking_reference} cancellation refund is ${processed ? 'processed' : providerStatus === 'failed' ? 'under review' : 'being processed'}.`, { bookingId: booking.id, refundId: refund.id }).catch(() => {}),
      createNotification(booking.host_id, 'booking_cancelled', 'Booking cancelled', `Booking ${booking.booking_reference} has been cancelled and its payment refund ${processed ? 'processed' : 'is being handled'}.`, { bookingId: booking.id, refundId: refund.id }).catch(() => {}),
    ]);
    return { status: processed ? 'refunded' : providerStatus === 'failed' ? 'refund_action_required' : 'refund_pending', providerStatus };
  } catch (error) {
    await query("UPDATE refunds SET status = 'manual_review', reason = COALESCE(reason,'') || $2 WHERE id = $1", [refund.id, ` Paystack cancellation refund needs manual review: ${String(error.message).slice(0, 400)}`]).catch(() => {});
    await notifyPlatformAdmins(
      'Booking refund needs manual review',
      `Automatic refund failed for booking ${booking.booking_reference} / payment ${payment.reference}: ${String(error.message).slice(0, 300)}`,
      { bookingId: booking.id, refundId: refund.id },
    );
    await createNotification(booking.guest_id, 'refund_update', 'Refund under review', `Your cancellation is recorded. The payment provider could not complete the refund automatically, so BookInn support has been alerted.`, { bookingId: booking.id, refundId: refund.id }).catch(() => {});
    return { status: 'refund_action_required', providerStatus: 'manual_review' };
  }
}

module.exports = { applyProcessedRefund, submitBookingRefund, notifyPlatformAdmins };
