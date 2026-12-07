const express = require('express');
const { z } = require('zod');
const { query, withTransaction } = require('../db/pool');
const { authRequired, requireRole } = require('../middleware/auth');
const { ApiError, asyncHandler } = require('../utils/errors');
const { paystackRequest, verifyPaystackWebhook } = require('../services/paystack');
const { createNotification } = require('../services/notifications');
const { applyProcessedRefund } = require('../services/refunds');
const { env } = require('../config/env');

const router = express.Router();

async function notifyPlatformAdmins(title, body, data = {}) {
  const admins = await query("SELECT id FROM users WHERE role = 'admin' AND account_state = 'active'");
  await Promise.all(admins.rows.map((admin) => createNotification(admin.id, 'payment_review', title, body, data).catch(() => {})));
}

async function submitAutomaticRefund(refund, payment, reason) {
  try {
    const providerRefund = await paystackRequest('/refund', { method: 'POST', body: {
      transaction: payment.reference,
      amount: Math.round(Number(payment.amount) * 100),
      currency: payment.currency,
      reference: refund.provider_reference,
      customer_note: 'Your booking could not be confirmed because its temporary inventory hold expired. The payment is being refunded.',
      merchant_note: reason,
    } });
    const providerStatus = String(providerRefund.status || 'pending').toLowerCase();
    const completed = providerStatus === 'processed' || providerStatus === 'success';
    await withTransaction(async (client) => {
      await client.query('UPDATE refunds SET status = $2 WHERE id = $1', [refund.id, completed ? 'processed' : providerStatus === 'failed' ? 'failed' : 'processing']);
      if (completed) {
        await client.query("UPDATE payments SET status = 'refunded' WHERE id = $1", [payment.id]);
        await client.query("UPDATE bookings SET status = 'refunded' WHERE id = $1 AND status IN ('pending_payment','expired','cancelled')", [payment.booking_id]);
      }
    });
    await notifyPlatformAdmins(
      completed ? 'Automatic booking refund processed' : 'Automatic booking refund submitted',
      `Payment ${payment.reference} was charged after its inventory hold expired. Refund status: ${providerStatus}.`,
      { bookingId: payment.booking_id, paymentId: payment.id, refundId: refund.id },
    );
    return { status: completed ? 'refunded' : 'refund_pending', providerStatus };
  } catch (error) {
    await query("UPDATE refunds SET status = 'manual_review', reason = COALESCE(reason,'') || $2 WHERE id = $1", [refund.id, ` Provider refund request needs review: ${String(error.message).slice(0, 400)}`]).catch(() => {});
    await notifyPlatformAdmins(
      'Booking refund needs manual review',
      `Payment ${payment.reference} was charged after the booking hold expired. Automatic refund failed: ${String(error.message).slice(0, 300)}`,
      { bookingId: payment.booking_id, paymentId: payment.id, refundId: refund.id },
    );
    return { status: 'refund_action_required', providerStatus: 'manual_review' };
  }
}

async function finalizeSuccessfulPayment(reference, providerData = {}) {
  const outcome = await withTransaction(async (client) => {
    const paymentResult = await client.query('SELECT * FROM payments WHERE reference = $1 FOR UPDATE', [reference]);
    const payment = paymentResult.rows[0];
    if (!payment) return null;
    const bookingResult = await client.query('SELECT * FROM bookings WHERE id = $1 FOR UPDATE', [payment.booking_id]);
    const booking = bookingResult.rows[0];
    if (!booking) throw new Error('Payment booking record is missing.');
    if (Number(providerData.amount) !== Math.round(Number(payment.amount) * 100) || providerData.currency !== payment.currency) {
      throw new Error('Verified Paystack amount or currency does not match the booking payment record.');
    }
    if (payment.status === 'refunded') return { payment, booking, alreadyProcessed: true, refundStatus: 'refunded' };
    if (payment.status === 'success') {
      const existingRefund = await client.query('SELECT * FROM refunds WHERE payment_id = $1 ORDER BY created_at DESC LIMIT 1 FOR UPDATE', [payment.id]);
      if (existingRefund.rowCount) {
        const refund = existingRefund.rows[0];
        if (refund.status === 'processed') {
          await client.query("UPDATE payments SET status = 'refunded' WHERE id = $1", [payment.id]);
          await client.query("UPDATE bookings SET status = 'refunded' WHERE id = $1 AND status IN ('pending_payment','expired','cancelled')", [booking.id]);
          return { payment: { ...payment, status: 'refunded' }, booking, alreadyProcessed: true, refundStatus: 'refunded' };
        }
        if (refund.status === 'processing' || refund.status === 'pending') {
          return { payment, booking, alreadyProcessed: true, refundStatus: 'refund_pending' };
        }
        if (refund.status === 'manual_review') {
          return { payment, booking, alreadyProcessed: true, refundStatus: 'refund_action_required' };
        }
        return { payment, booking, alreadyProcessed: true, refund };
      }
      return { payment, booking, alreadyProcessed: true };
    }

    await client.query(
      `UPDATE payments SET status = 'success', provider_transaction_id = $2, provider_response = $3::jsonb, paid_at = now()
        WHERE id = $1`,
      [payment.id, providerData.id ? String(providerData.id) : null, JSON.stringify(providerData)],
    );

    const holdIsActive = booking.status === 'pending_payment' && booking.hold_expires_at && new Date(booking.hold_expires_at) > new Date();
    if (!holdIsActive) {
      const refundReference = `BIREF-${require('node:crypto').randomBytes(12).toString('hex').toUpperCase()}`;
      const refundResult = await client.query(
        `INSERT INTO refunds (payment_id, booking_id, provider_reference, amount, reason, status)
         VALUES ($1,$2,$3,$4,$5,'pending')
         ON CONFLICT (payment_id) DO UPDATE SET reason = EXCLUDED.reason
         RETURNING *`,
        [payment.id, booking.id, refundReference, payment.amount, 'Payment completed after the booking inventory hold expired.'],
      );
      if (booking.status === 'pending_payment') await client.query("UPDATE bookings SET status = 'expired' WHERE id = $1", [booking.id]);
      return { payment: { ...payment, status: 'success' }, booking, refund: refundResult.rows[0], refundRequired: true, alreadyProcessed: false };
    }

    const updatedBooking = await client.query(
      `UPDATE bookings SET status = 'confirmed', confirmed_at = COALESCE(confirmed_at, now()), hold_expires_at = NULL
        WHERE id = $1 AND status = 'pending_payment' RETURNING *`,
      [booking.id],
    );
    if (!updatedBooking.rowCount) throw new Error('Booking changed while finalizing payment; transaction was not confirmed.');
    // Credit gross guest payment, then record the platform fee separately.
    await client.query(
      `INSERT INTO ledger_entries (host_id, booking_id, entry_type, amount, description)
       VALUES ($1,$2,'booking_credit',$3,'Gross accommodation booking payment')`,
      [booking.host_id, booking.id, Number(booking.total_amount)],
    );
    if (Number(booking.platform_fee) > 0) await client.query(
      `INSERT INTO ledger_entries (host_id, booking_id, entry_type, amount, description)
       VALUES ($1,$2,'platform_fee',$3,'BookInn platform fee')`,
      [booking.host_id, booking.id, -Number(booking.platform_fee)],
    );
    return { payment: { ...payment, status: 'success' }, booking: updatedBooking.rows[0], alreadyProcessed: false };
  });

  if (!outcome) return null;
  if (outcome.refundRequired) {
    const refundResult = await submitAutomaticRefund(outcome.refund, outcome.payment, 'Booking inventory hold expired before Paystack confirmed payment.');
    return { ...outcome, refundResult };
  }
  if (outcome.refund) {
    const refundResult = await submitAutomaticRefund(outcome.refund, outcome.payment, 'Retrying a booking refund after an unsuccessful earlier attempt.');
    return { ...outcome, refundResult };
  }
  if (outcome.booking && !outcome.alreadyProcessed) {
    await createNotification(outcome.booking.guest_id, 'booking_confirmed', 'Booking confirmed', `Your booking ${outcome.booking.booking_reference} is confirmed.`, { bookingId: outcome.booking.id }).catch(() => {});
    await createNotification(outcome.booking.host_id, 'payment_received', 'Payment received', `Payment received for booking ${outcome.booking.booking_reference}.`, { bookingId: outcome.booking.id }).catch(() => {});
  }
  return outcome;
}

async function updatePayoutFromWebhook(eventType, transferData) {
  const reference = transferData?.reference;
  if (!reference) return;
  await withTransaction(async (client) => {
    const found = await client.query('SELECT * FROM host_payouts WHERE provider_reference = $1 FOR UPDATE', [reference]);
    const payout = found.rows[0];
    if (!payout) return;
    if (eventType === 'transfer.success' && payout.status !== 'success') {
      await client.query(
        `UPDATE host_payouts SET status = 'success', provider_transfer_code = COALESCE($2, provider_transfer_code), processed_at = COALESCE(processed_at, now()), failure_reason = NULL WHERE id = $1`,
        [payout.id, transferData.transfer_code || null],
      );
      await client.query(
        `INSERT INTO ledger_entries (host_id, payout_id, entry_type, amount, description)
         SELECT $1,$2,'payout_debit',$3,'Host Mobile Money payout'
         WHERE NOT EXISTS (SELECT 1 FROM ledger_entries WHERE payout_id = $2 AND entry_type = 'payout_debit')`,
        [payout.host_id, payout.id, -Number(payout.amount)],
      );
    } else if (eventType === 'transfer.failed' && payout.status !== 'success') {
      await client.query(
        `UPDATE host_payouts SET status = 'failed', failure_reason = $2, processed_at = now(), provider_transfer_code = COALESCE($3, provider_transfer_code) WHERE id = $1`,
        [payout.id, String(transferData.reason || transferData.message || 'Paystack transfer failed').slice(0, 500), transferData.transfer_code || null],
      );
    } else if (eventType === 'transfer.reversed' && payout.status === 'success') {
      await client.query(`UPDATE host_payouts SET status = 'reversed', processed_at = now() WHERE id = $1`, [payout.id]);
      await client.query(
        `INSERT INTO ledger_entries (host_id, payout_id, entry_type, amount, description)
         SELECT $1,$2,'adjustment',$3,'Reversal of host payout'
         WHERE NOT EXISTS (SELECT 1 FROM ledger_entries WHERE payout_id = $2 AND entry_type = 'adjustment')`,
        [payout.host_id, payout.id, Number(payout.amount)],
      );
    }
  });
}

router.post('/initialize', authRequired, requireRole('guest'), asyncHandler(async (req, res) => {
  const input = z.object({ bookingId: z.string().uuid(), method: z.enum(['mobile_money', 'card', 'bank_transfer']), phone: z.string().trim().optional(), provider: z.enum(['mtn', 'atl', 'vod']).optional() }).parse(req.body);
  if (input.method === 'mobile_money' && (!input.phone || !input.provider)) throw new ApiError(400, 'Enter the MoMo phone number and network to continue.', 'MOMO_DETAILS_REQUIRED');

  // Lock the booking before checking/creating a charge, preventing rapid taps or
  // request retries from creating duplicate Paystack transactions.
  const allocation = await withTransaction(async (client) => {
    const bookingResult = await client.query(
      `SELECT b.*, u.email AS guest_email FROM bookings b JOIN users u ON u.id = b.guest_id
        WHERE b.id = $1 AND b.guest_id = $2 FOR UPDATE OF b`,
      [input.bookingId, req.user.id],
    );
    const booking = bookingResult.rows[0];
    if (!booking || booking.status !== 'pending_payment' || !booking.hold_expires_at || new Date(booking.hold_expires_at) <= new Date()) {
      throw new ApiError(409, 'This booking payment hold has expired. Please choose dates again.', 'BOOKING_HOLD_EXPIRED');
    }
    const active = await client.query(
      `SELECT * FROM payments WHERE booking_id = $1 AND status IN ('initialized','pending','success')
        ORDER BY created_at DESC LIMIT 1 FOR UPDATE`, [booking.id],
    );
    if (active.rowCount) return { booking, existing: active.rows[0] };
    const reference = `BIPAY-${Date.now()}-${require('node:crypto').randomBytes(4).toString('hex').toUpperCase()}`;
    const inserted = await client.query(
      `INSERT INTO payments (booking_id, user_id, reference, amount, currency, method, status)
       VALUES ($1,$2,$3,$4,'GHS',$5,'initialized') RETURNING *`,
      [booking.id, req.user.id, reference, booking.total_amount, input.method],
    );
    return { booking, payment: inserted.rows[0] };
  });

  if (allocation.existing) {
    const existing = allocation.existing;
    if (existing.status === 'success') {
      return res.json({ success: true, alreadyPaid: true, payment: { reference: existing.reference, status: 'success', authorizationUrl: existing.authorization_url || null, amount: Number(existing.amount), currency: existing.currency } });
    }
    return res.json({ success: true, existingPayment: true, payment: { reference: existing.reference, status: existing.status, authorizationUrl: existing.authorization_url || null, displayText: existing.provider_response?.display_text || null, amount: Number(existing.amount), currency: existing.currency } });
  }

  const { booking, payment } = allocation;
  try {
    let providerResponse;
    if (input.method === 'mobile_money') {
      providerResponse = await paystackRequest('/charge', { method: 'POST', body: {
        email: booking.guest_email,
        amount: Math.round(Number(booking.total_amount) * 100),
        currency: 'GHS',
        reference: payment.reference,
        mobile_money: { phone: input.phone, provider: input.provider },
        metadata: { booking_id: booking.id, booking_reference: booking.booking_reference },
      } });
    } else {
      providerResponse = await paystackRequest('/transaction/initialize', { method: 'POST', body: {
        email: booking.guest_email,
        amount: Math.round(Number(booking.total_amount) * 100),
        currency: 'GHS',
        reference: payment.reference,
        channels: input.method === 'card' ? ['card'] : ['bank_transfer'],
        callback_url: env.paystackCallbackUrl || undefined,
        metadata: { booking_id: booking.id, booking_reference: booking.booking_reference },
      } });
    }
    await query(
      `UPDATE payments SET status = 'pending', authorization_url = $2, provider_response = $3::jsonb, provider_reference = $4
       WHERE reference = $1`,
      [payment.reference, providerResponse.authorization_url || null, JSON.stringify(providerResponse), providerResponse.reference || payment.reference],
    );
    res.status(201).json({ success: true, payment: { reference: payment.reference, status: providerResponse.status || 'pending', authorizationUrl: providerResponse.authorization_url || null, displayText: providerResponse.display_text || null, amount: Number(booking.total_amount), currency: 'GHS' } });
  } catch (error) {
    await query("UPDATE payments SET status = 'failed', failed_at = now() WHERE reference = $1 AND status <> 'success'", [payment.reference]).catch(() => {});
    throw error;
  }
}));

router.get('/verify/:reference', authRequired, requireRole('guest'), asyncHandler(async (req, res) => {
  const paymentResult = await query('SELECT * FROM payments WHERE reference = $1 AND user_id = $2', [req.params.reference, req.user.id]);
  const payment = paymentResult.rows[0];
  if (!payment) throw new ApiError(404, 'Payment reference not found.', 'PAYMENT_NOT_FOUND');
  if (payment.status === 'refunded') return res.json({ success: true, status: 'refunded', alreadyVerified: true });
  if (payment.status === 'success') {
    const refund = await query('SELECT status FROM refunds WHERE payment_id = $1 ORDER BY created_at DESC LIMIT 1', [payment.id]);
    const refundStatus = refund.rows[0]?.status;
    const status = refundStatus === 'processed' ? 'refunded'
      : ['pending', 'processing'].includes(refundStatus) ? 'refund_pending'
      : refundStatus === 'manual_review' ? 'refund_action_required' : 'success';
    return res.json({ success: true, status, alreadyVerified: true });
  }
  const provider = await paystackRequest(`/transaction/verify/${encodeURIComponent(payment.reference)}`);
  if (provider.status === 'success') {
    const outcome = await finalizeSuccessfulPayment(payment.reference, provider);
    const finalStatus = outcome?.refundResult?.status || outcome?.refundStatus || 'success';
    return res.json({ success: true, status: finalStatus, bookingId: outcome?.booking?.id, refundStatus: outcome?.refundResult?.providerStatus });
  }
  const mapped = ['failed','abandoned','reversed'].includes(provider.status) ? provider.status : 'pending';
  await query('UPDATE payments SET status = $2, provider_response = $3::jsonb WHERE reference = $1 AND status <> \'success\'', [payment.reference, mapped, JSON.stringify(provider)]);
  res.json({ success: true, status: mapped, providerMessage: provider.gateway_response || provider.message || null });
}));

// Paystack webhooks must receive the exact raw bytes before the global JSON parser.
const webhookRouter = express.Router();
webhookRouter.post('/paystack', express.raw({ type: 'application/json', limit: '1mb' }), asyncHandler(async (req, res) => {
  const signature = req.get('paystack-signature') || req.get('x-paystack-signature');
  if (!verifyPaystackWebhook(req.body, signature)) return res.sendStatus(401);
  const event = JSON.parse(req.body.toString('utf8'));
  const data = event?.data || {};
  const reference = data.reference || data.transaction_reference || null;
  // Refund lifecycle notifications use refund_reference (which may be null on
  // refund.pending) plus transaction_reference. The event type is included so
  // pending/processing/failed notifications for one transaction remain distinct.
  const eventReference = data.id || data.refund_reference || data.reference || data.transaction_reference || null;
  const eventId = eventReference ? `${event.event}:${eventReference}` : null;
  const inserted = await query(
    `INSERT INTO payment_webhook_events (provider, event_id, event_type, payload, signature_verified)
     VALUES ('paystack',$1,$2,$3::jsonb,true) ON CONFLICT (provider,event_id) WHERE event_id IS NOT NULL DO NOTHING RETURNING id`,
    [eventId, event.event || 'unknown', JSON.stringify(event)],
  );
  if (!inserted.rowCount) {
    const prior = eventId ? await query('SELECT processed_at FROM payment_webhook_events WHERE provider = $1 AND event_id = $2', ['paystack', eventId]) : { rows: [] };
    if (prior.rows[0]?.processed_at) return res.sendStatus(200);
    if (eventId) await query('DELETE FROM payment_webhook_events WHERE provider = $1 AND event_id = $2 AND processed_at IS NULL', ['paystack', eventId]);
    return res.sendStatus(503);
  }
  try {
    if (event.event === 'charge.success' && reference) await finalizeSuccessfulPayment(reference, data);
    if (['transfer.success', 'transfer.failed', 'transfer.reversed'].includes(event.event)) await updatePayoutFromWebhook(event.event, data);

    const refundEventStates = {
      'refund.pending': 'pending',
      'refund.processing': 'processing',
      'refund.needs-attention': 'manual_review',
      'refund.failed': 'manual_review',
    };
    if (event.event === 'refund.processed' || Object.hasOwn(refundEventStates, event.event)) {
      const refundReference = data.refund_reference || data.reference || null;
      const transactionReference = data.transaction_reference || data.transaction?.reference || null;
      const refundResult = await query(
        `SELECT r.id, r.payment_id, r.booking_id, r.status, p.reference AS payment_reference,
                b.booking_reference, b.guest_id, b.host_id
           FROM refunds r
           JOIN payments p ON p.id = r.payment_id
           JOIN bookings b ON b.id = r.booking_id
          WHERE ($1::text IS NOT NULL AND r.provider_reference = $1)
             OR ($2::text IS NOT NULL AND p.reference = $2)
          ORDER BY r.created_at DESC LIMIT 1`,
        [refundReference, transactionReference],
      );
      const refund = refundResult.rows[0];
      if (!refund) {
        // Do not silently acknowledge a BookInn-looking refund event we cannot
        // reconcile. Paystack will retry after a 503 and operations can inspect it.
        throw new Error(`Paystack ${event.event} event did not match a BookInn refund (refund=${refundReference || 'n/a'}, transaction=${transactionReference || 'n/a'}).`);
      }

      if (event.event === 'refund.processed') {
        await withTransaction(async (client) => { await applyProcessedRefund(client, refund.id); });
        await Promise.all([
          createNotification(refund.guest_id, 'refund_update', 'Refund processed', `Your refund for booking ${refund.booking_reference} has been processed by the payment provider. Your bank or mobile money provider may take additional time to display the funds.`, { bookingId: refund.booking_id, refundId: refund.id }).catch(() => {}),
          createNotification(refund.host_id, 'refund_update', 'Booking refund processed', `The refund for booking ${refund.booking_reference} has been processed.`, { bookingId: refund.booking_id, refundId: refund.id }).catch(() => {}),
        ]);
      } else {
        const nextStatus = refundEventStates[event.event];
        await query('UPDATE refunds SET status = $2, updated_at = now() WHERE id = $1', [refund.id, nextStatus]);
        if (['refund.needs-attention', 'refund.failed'].includes(event.event)) {
          const reason = event.event === 'refund.needs-attention'
            ? 'Paystack requires customer bank details before this refund can continue.'
            : 'Paystack reported that the refund failed and the merchant account was credited. Manual reconciliation is required.';
          await query("UPDATE refunds SET reason = COALESCE(reason, '') || $2 WHERE id = $1", [refund.id, ` ${reason}`]);
          await notifyPlatformAdmins(
            event.event === 'refund.needs-attention' ? 'Refund needs customer bank details' : 'Refund failed — manual reconciliation required',
            `${reason} Booking ${refund.booking_reference}; payment ${refund.payment_reference}. Host funds remain reserved until the case is resolved.`,
            { bookingId: refund.booking_id, refundId: refund.id, paymentReference: refund.payment_reference, paystackEvent: event.event },
          );
          await createNotification(refund.guest_id, 'refund_update', 'Refund needs attention', `Your refund for booking ${refund.booking_reference} is taking longer because the payment provider needs additional information. BookInn support has been notified.`, { bookingId: refund.booking_id, refundId: refund.id }).catch(() => {});
        }
      }
    }
    await query('UPDATE payment_webhook_events SET processed_at = now() WHERE id = $1', [inserted.rows[0].id]);
    return res.sendStatus(200);
  } catch (error) {
    await query('DELETE FROM payment_webhook_events WHERE id = $1 AND processed_at IS NULL', [inserted.rows[0].id]).catch(() => {});
    console.error('[payments] webhook processing failed:', error.message);
    return res.sendStatus(503);
  }
}));

module.exports = { router, webhookRouter };
