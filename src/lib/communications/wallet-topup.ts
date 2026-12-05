import {
  createRazorpayOrder,
  getRazorpayMode,
  verifyRazorpayPaymentSignature,
} from "@/lib/billing/razorpay";
import { isCommunicationsWalletTopupEnabled } from "@/lib/communications/env";
import { adjustWallet } from "@/lib/communications/wallet";
import { ensureSeeded, sql, sqlOne } from "@/lib/db";

const TOPUP_DISABLED =
  "Communication credit recharge is currently managed by Sambhal Admin. Please contact your account administrator to request additional credits.";

/**
 * Razorpay wallet top-up (isolated). Default disabled via
 * COMMUNICATIONS_WALLET_TOPUP_ENABLED. Keep this module for future reactivation.
 */
export async function createWalletTopupOrder(input: {
  accountId: string;
  amountInr: number;
  actorUserId?: string | null;
}) {
  if (!isCommunicationsWalletTopupEnabled()) {
    return { ok: false as const, error: TOPUP_DISABLED, disabled: true as const };
  }
  await ensureSeeded();
  const amountInr = Math.round(Number(input.amountInr));
  if (!Number.isFinite(amountInr) || amountInr < 100) {
    return { ok: false as const, error: "Minimum top-up is ₹100" };
  }
  if (amountInr > 500_000) {
    return { ok: false as const, error: "Maximum top-up is ₹500,000" };
  }
  const amountPaise = amountInr * 100;
  const idempotencyKey = `wallet_topup_${input.accountId}_${amountPaise}_${Date.now()}`;
  const order = await createRazorpayOrder({
    amountInr,
    receipt: `cw_${Date.now().toString(36)}`.slice(0, 40),
    notes: {
      purpose: "communication_wallet",
      account_id: input.accountId,
    },
  });

  const row = await sqlOne<{ id: string }>(
    `insert into communication_wallet_payments (
       account_id, amount_paise, status, razorpay_order_id, idempotency_key, receipt, meta
     ) values ($1,$2,'pending',$3,$4,$5,$6::jsonb)
     returning id`,
    [
      input.accountId,
      amountPaise,
      order.order_id,
      idempotencyKey,
      order.order_id,
      JSON.stringify({
        mode: order.mode,
        actor_user_id: input.actorUserId || null,
      }),
    ],
  );

  return {
    ok: true as const,
    paymentId: row?.id,
    order_id: order.order_id,
    amount_paise: order.amount_paise,
    currency: order.currency,
    key_id: order.key_id,
    demo: order.demo,
  };
}

export async function verifyAndCreditWalletTopup(input: {
  accountId: string;
  orderId: string;
  paymentId: string;
  signature: string;
}) {
  if (!isCommunicationsWalletTopupEnabled()) {
    return { ok: false as const, error: TOPUP_DISABLED, disabled: true as const };
  }
  await ensureSeeded();
  const row = await sqlOne<{
    id: string;
    amount_paise: number;
    status: string;
    razorpay_payment_id: string | null;
  }>(
    `select id, amount_paise, status, razorpay_payment_id
     from communication_wallet_payments
     where account_id = $1 and razorpay_order_id = $2`,
    [input.accountId, input.orderId],
  );
  if (!row) return { ok: false as const, error: "order_not_found" };
  if (row.status === "paid") {
    return { ok: true as const, duplicate: true as const, amountPaise: row.amount_paise };
  }

  const mode = getRazorpayMode();
  const valid =
    mode === "demo"
      ? Boolean(input.paymentId && input.orderId)
      : verifyRazorpayPaymentSignature({
          orderId: input.orderId,
          paymentId: input.paymentId,
          signature: input.signature,
        });
  if (!valid) return { ok: false as const, error: "invalid_signature" };

  const credited = await adjustWallet({
    accountId: input.accountId,
    amountPaise: row.amount_paise,
    idempotencyKey: `wallet_topup_credit:${row.id}`,
    reason: `Razorpay wallet top-up ${input.paymentId}`,
  });
  if (!credited.ok) return { ok: false as const, error: "wallet_credit_failed" };

  await sql(
    `update communication_wallet_payments
     set status = 'paid',
         razorpay_payment_id = $2,
         razorpay_signature = $3,
         updated_at = now()
     where id = $1`,
    [row.id, input.paymentId, input.signature],
  );

  return {
    ok: true as const,
    duplicate: Boolean(credited.duplicate),
    amountPaise: row.amount_paise,
    balancePaise: credited.balancePaise,
  };
}

export async function creditWalletFromRazorpayWebhook(input: {
  orderId: string;
  paymentId: string;
}) {
  // When top-up is deferred, ignore wallet payment rows so SaaS subscription
  // webhook handling continues. Historical communication_wallet_payments are preserved.
  if (!isCommunicationsWalletTopupEnabled()) {
    return { ok: false as const, error: "wallet_topup_disabled", disabled: true as const };
  }
  await ensureSeeded();
  const row = await sqlOne<{
    id: string;
    account_id: string;
    amount_paise: number;
    status: string;
  }>(
    `select id, account_id, amount_paise, status
     from communication_wallet_payments
     where razorpay_order_id = $1`,
    [input.orderId],
  );
  if (!row) return { ok: false as const, error: "order_not_found" };
  if (row.status === "paid") return { ok: true as const, duplicate: true as const };

  const credited = await adjustWallet({
    accountId: row.account_id,
    amountPaise: row.amount_paise,
    idempotencyKey: `wallet_topup_credit:${row.id}`,
    reason: `Razorpay webhook top-up ${input.paymentId}`,
  });
  if (!credited.ok) return { ok: false as const, error: "wallet_credit_failed" };

  await sql(
    `update communication_wallet_payments
     set status = 'paid', razorpay_payment_id = $2, updated_at = now()
     where id = $1`,
    [row.id, input.paymentId],
  );
  return { ok: true as const, duplicate: Boolean(credited.duplicate) };
}
