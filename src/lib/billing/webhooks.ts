import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import {
  verifyAndActivatePayment,
  markPaymentFailed,
} from "@/lib/billing/subscriptions";
import { verifyRazorpayWebhookSignature } from "@/lib/billing/razorpay";

/**
 * Process Razorpay webhooks with signature verification + idempotency.
 */
export async function processRazorpayWebhook(input: {
  rawBody: string;
  signature: string | null;
}) {
  await ensureSeeded();

  const mode = process.env.RAZORPAY_KEY_ID ? "live_or_test" : "demo";
  if (mode !== "demo") {
    const ok = verifyRazorpayWebhookSignature(input.rawBody, input.signature);
    if (!ok) return { ok: false as const, error: "invalid_webhook_signature" };
  } else if (process.env.RAZORPAY_WEBHOOK_SECRET) {
    const ok = verifyRazorpayWebhookSignature(input.rawBody, input.signature);
    if (!ok) return { ok: false as const, error: "invalid_webhook_signature" };
  }

  let payload: {
    event?: string;
    id?: string;
    payload?: {
      payment?: { entity?: Record<string, unknown> };
      order?: { entity?: Record<string, unknown> };
    };
  };
  try {
    payload = JSON.parse(input.rawBody);
  } catch {
    return { ok: false as const, error: "invalid_json" };
  }

  const providerEventId = payload.id || null;
  if (providerEventId) {
    const dup = await sqlOne(
      `select id from billing_events where provider_event_id=$1`,
      [providerEventId],
    );
    if (dup) {
      return { ok: true as const, duplicate: true as const };
    }
  }

  const eventType = payload.event || "unknown";
  const paymentEntity = payload.payload?.payment?.entity;
  const orderId = String(paymentEntity?.order_id || "");
  const paymentId = String(paymentEntity?.id || "");

  let accountId: string | null = null;
  if (orderId) {
    const pay = await sqlOne<{ account_id: string }>(
      `select account_id from payments where razorpay_order_id=$1`,
      [orderId],
    );
    accountId = pay?.account_id || null;
  }

  const eventRow = await sqlOne<{ id: string }>(
    `insert into billing_events (account_id, provider_event_id, event_type, payload)
     values ($1,$2,$3,$4::jsonb)
     returning id`,
    [accountId, providerEventId, eventType, input.rawBody],
  );

  try {
    // Communication wallet top-ups use communication_wallet_payments, not SaaS payments.
    if (eventType === "payment.captured" && orderId && paymentId) {
      const { creditWalletFromRazorpayWebhook } = await import(
        "@/lib/communications/wallet-topup"
      );
      const walletCredit = await creditWalletFromRazorpayWebhook({
        orderId,
        paymentId,
      });
      if (walletCredit.ok) {
        await sql(`update billing_events set processed=true where id=$1`, [eventRow?.id]);
        return {
          ok: true as const,
          duplicate: Boolean(walletCredit.duplicate),
          event: eventType,
          purpose: "communication_wallet",
        };
      }
    }

    if (eventType === "payment.captured" && orderId && paymentId && accountId) {
      // Webhook path: signature already verified at webhook level; mint internal verify
      // using stored verification by accepting provider payment id with order HMAC when keys exist.
      // For captured webhooks, mark captured via verify using notes — require order match only
      // after webhook signature validation.
      const payment = await sqlOne<{
        verification_token: string | null;
        status: string;
      }>(`select verification_token, status from payments where razorpay_order_id=$1`, [
        orderId,
      ]);
      if (payment?.status !== "captured") {
        // Use a trusted server path after webhook HMAC: update via verifyAndActivate with
        // recomputed signature when key secret available, else direct capture for signed webhook.
        const { getRazorpayCredentials, signRazorpayPayment } = await import(
          "@/lib/billing/razorpay"
        );
        const creds = getRazorpayCredentials();
        const secret =
          creds.mode === "demo"
            ? process.env.RAZORPAY_DEMO_SIGNING_SECRET?.trim() ||
              process.env.PORTAL_CREDENTIALS_KEY?.trim() ||
              "sambhal-demo-razorpay-signing"
            : creds.keySecret;
        const signature = signRazorpayPayment(orderId, paymentId, secret);
        await verifyAndActivatePayment({
          accountId,
          orderId,
          paymentId,
          signature,
          verificationToken: payment?.verification_token,
        });
      }
    } else if (
      (eventType === "payment.failed" || eventType === "order.paid") &&
      orderId &&
      accountId &&
      eventType === "payment.failed"
    ) {
      await markPaymentFailed({
        accountId,
        orderId,
        reason: String(paymentEntity?.error_description || "webhook_payment_failed"),
      });
    }

    await sql(`update billing_events set processed=true where id=$1`, [eventRow?.id]);
    return { ok: true as const, duplicate: false as const, event: eventType };
  } catch (e) {
    const err = e instanceof Error ? e.message : "webhook_process_error";
    await sql(
      `update billing_events set processing_error=$2 where id=$1`,
      [eventRow?.id, err],
    );
    return { ok: false as const, error: err };
  }
}
