import { randomBytes } from "node:crypto";
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { ensureSubscriptionPlans, getPlanByCode, getPlanFeatures } from "@/lib/billing/plans";
import {
  createRazorpayOrder,
  getRazorpayMode,
  mintDemoPaymentSignature,
  verifyRazorpayPaymentSignature,
} from "@/lib/billing/razorpay";

function periodEnd(cycle: "monthly" | "yearly", from = new Date()) {
  const d = new Date(from);
  if (cycle === "yearly") d.setFullYear(d.getFullYear() + 1);
  else d.setMonth(d.getMonth() + 1);
  return d;
}

async function nextInvoiceNumber(accountId: string) {
  const count = await sqlOne<{ c: number }>(
    `select count(*)::int as c from invoices where account_id=$1`,
    [accountId],
  );
  const n = (count?.c || 0) + 1;
  return `INV-${new Date().getFullYear()}-${String(n).padStart(5, "0")}`;
}

export async function getActiveSubscription(accountId: string) {
  await ensureSubscriptionPlans();
  return sqlOne<{
    id: string;
    account_id: string;
    plan_id: string;
    status: string;
    billing_cycle: string;
    current_period_start: string | null;
    current_period_end: string | null;
    cancel_at_period_end: boolean;
    plan_code: string;
    plan_name: string;
    price_inr_monthly: number;
    price_inr_yearly: number;
  }>(
    `select s.*, p.code as plan_code, p.name as plan_name,
            p.price_inr_monthly, p.price_inr_yearly
     from subscriptions s
     join subscription_plans p on p.id = s.plan_id
     where s.account_id=$1
       and s.status in ('trialing','active','past_due','paused','pending')
     order by s.created_at desc
     limit 1`,
    [accountId],
  );
}

export async function startCheckout(input: {
  accountId: string;
  planCode: string;
  billingCycle: "monthly" | "yearly";
  couponCode?: string | null;
}) {
  await ensureSeeded();
  await ensureSubscriptionPlans();
  const plan = await getPlanByCode(input.planCode);
  if (!plan || !plan.active) return { ok: false as const, error: "plan_not_found" };
  if (plan.is_custom && Number(plan.price_inr_monthly) <= 0) {
    return { ok: false as const, error: "enterprise_contact_sales" };
  }

  let amount =
    input.billingCycle === "yearly"
      ? Number(plan.price_inr_yearly)
      : Number(plan.price_inr_monthly);
  let couponId: string | null = null;
  if (input.couponCode) {
    const coupon = await sqlOne<{
      id: string;
      percent_off: number | null;
      amount_off_inr: number | null;
      active: boolean;
      max_redemptions: number | null;
      redemption_count: number;
      expires_at: string | null;
    }>(`select * from billing_coupons where lower(code)=lower($1)`, [input.couponCode]);
    if (
      coupon?.active &&
      (!coupon.expires_at || new Date(coupon.expires_at) > new Date()) &&
      (coupon.max_redemptions == null || coupon.redemption_count < coupon.max_redemptions)
    ) {
      couponId = coupon.id;
      if (coupon.percent_off) amount = Math.max(0, amount * (1 - Number(coupon.percent_off) / 100));
      if (coupon.amount_off_inr) amount = Math.max(0, amount - Number(coupon.amount_off_inr));
    }
  }

  // Close previous pending subscriptions for this account
  await sql(
    `update subscriptions set status='cancelled', cancelled_at=now(), updated_at=now()
     where account_id=$1 and status='pending'`,
    [input.accountId],
  );

  const sub = await sqlOne<{ id: string }>(
    `insert into subscriptions
      (account_id, plan_id, status, billing_cycle, coupon_id, demo, current_period_start)
     values ($1,$2,'pending',$3,$4,$5,now())
     returning id`,
    [
      input.accountId,
      plan.id,
      input.billingCycle,
      couponId,
      getRazorpayMode() === "demo",
    ],
  );
  if (!sub) return { ok: false as const, error: "subscription_create_failed" };

  const verificationToken = randomBytes(24).toString("hex");
  const idempotencyKey = `checkout:${input.accountId}:${plan.code}:${input.billingCycle}:${Date.now()}`;
  const order = await createRazorpayOrder({
    amountInr: amount,
    receipt: sub.id.replace(/-/g, "").slice(0, 40),
    notes: { account_id: input.accountId, plan: plan.code, subscription_id: sub.id },
  });

  const payment = await sqlOne<{ id: string }>(
    `insert into payments
      (account_id, subscription_id, plan_id, amount_inr, status, razorpay_order_id,
       verification_token, idempotency_key, demo, meta)
     values ($1,$2,$3,$4,'pending',$5,$6,$7,$8,$9::jsonb)
     returning id`,
    [
      input.accountId,
      sub.id,
      plan.id,
      amount,
      order.order_id,
      verificationToken,
      idempotencyKey,
      order.demo,
      JSON.stringify({ billing_cycle: input.billingCycle, mode: order.mode }),
    ],
  );

  await sql(
    `insert into billing_events (account_id, event_type, payload)
     values ($1,'checkout.created',$2::jsonb)`,
    [
      input.accountId,
      JSON.stringify({
        subscription_id: sub.id,
        payment_id: payment?.id,
        order_id: order.order_id,
        amount,
      }),
    ],
  );

  return {
    ok: true as const,
    subscription_id: sub.id,
    payment_id: payment?.id,
    order_id: order.order_id,
    amount_inr: amount,
    currency: "INR",
    key_id: order.key_id,
    mode: order.mode,
    demo: order.demo,
    verification_token: verificationToken,
    plan: { code: plan.code, name: plan.name },
  };
}

/**
 * Activate subscription only after verified payment signature (or authorized admin adjust).
 * Never call this from a bare redirect/query-param success page.
 */
export async function verifyAndActivatePayment(input: {
  accountId: string;
  orderId: string;
  paymentId: string;
  signature: string;
  verificationToken?: string | null;
}) {
  await ensureSeeded();

  const payment = await sqlOne<{
    id: string;
    account_id: string;
    subscription_id: string | null;
    plan_id: string | null;
    amount_inr: number;
    status: string;
    razorpay_order_id: string | null;
    razorpay_payment_id: string | null;
    verification_token: string | null;
    demo: boolean;
  }>(
    `select * from payments where account_id=$1 and razorpay_order_id=$2`,
    [input.accountId, input.orderId],
  );
  if (!payment) return { ok: false as const, error: "payment_not_found" };
  if (payment.account_id !== input.accountId) {
    return { ok: false as const, error: "tenant_mismatch" };
  }
  if (payment.status === "captured") {
    return { ok: true as const, already_processed: true as const, payment_id: payment.id };
  }

  if (
    input.verificationToken &&
    payment.verification_token &&
    input.verificationToken !== payment.verification_token
  ) {
    return { ok: false as const, error: "invalid_verification_token" };
  }

  const valid = verifyRazorpayPaymentSignature({
    orderId: input.orderId,
    paymentId: input.paymentId,
    signature: input.signature,
  });
  if (!valid) {
    await sql(
      `update payments set status='failed', failure_reason='invalid_signature', updated_at=now()
       where id=$1`,
      [payment.id],
    );
    await sql(
      `insert into billing_events (account_id, event_type, payload)
       values ($1,'payment.signature_failed',$2::jsonb)`,
      [input.accountId, JSON.stringify({ order_id: input.orderId })],
    );
    return { ok: false as const, error: "invalid_signature" };
  }

  // Idempotent capture
  if (payment.razorpay_payment_id && payment.razorpay_payment_id !== input.paymentId) {
    return { ok: false as const, error: "payment_id_mismatch" };
  }

  await sql(
    `update payments set
       status='captured',
       razorpay_payment_id=$2,
       razorpay_signature=$3,
       paid_at=now(),
       updated_at=now()
     where id=$1`,
    [payment.id, input.paymentId, input.signature],
  );

  const sub = payment.subscription_id
    ? await sqlOne<{
        id: string;
        billing_cycle: "monthly" | "yearly";
        plan_id: string;
      }>(`select * from subscriptions where id=$1 and account_id=$2`, [
        payment.subscription_id,
        input.accountId,
      ])
    : null;

  const start = new Date();
  const end = periodEnd(sub?.billing_cycle || "monthly", start);

  if (sub) {
    // Cancel other open subs for this account
    await sql(
      `update subscriptions set status='cancelled', cancelled_at=now(), updated_at=now()
       where account_id=$1 and id<>$2 and status in ('trialing','active','past_due','pending','paused')`,
      [input.accountId, sub.id],
    );
    await sql(
      `update subscriptions set
         status='active',
         current_period_start=$3,
         current_period_end=$4,
         updated_at=now()
       where id=$1 and account_id=$2`,
      [sub.id, input.accountId, start.toISOString(), end.toISOString()],
    );
  }

  const plan = sub?.plan_id
    ? await sqlOne<{ code: string; name: string }>(
        `select code, name from subscription_plans where id=$1`,
        [sub.plan_id],
      )
    : null;

  await sql(
    `update accounts set
       status='active',
       subscription_plan=coalesce($2, subscription_plan),
       subscription_status='active',
       updated_at=now()
     where id=$1`,
    [input.accountId, plan?.code || null],
  );

  const invoiceNumber = await nextInvoiceNumber(input.accountId);
  const invoice = await sqlOne<{ id: string }>(
    `insert into invoices
      (account_id, subscription_id, payment_id, invoice_number, amount_inr, status,
       period_start, period_end, issued_at, pdf_html)
     values ($1,$2,$3,$4,$5,'paid',$6,$7,now(),$8)
     returning id`,
    [
      input.accountId,
      sub?.id || null,
      payment.id,
      invoiceNumber,
      payment.amount_inr,
      start.toISOString(),
      end.toISOString(),
      `<html><body><h1>Invoice ${invoiceNumber}</h1><p>Plan: ${plan?.name || ""}</p><p>Amount: ₹${payment.amount_inr}</p><p>Paid via Razorpay</p></body></html>`,
    ],
  );

  await sql(
    `insert into billing_events (account_id, provider_event_id, event_type, payload, processed)
     values ($1,$2,'payment.captured',$3::jsonb,true)`,
    [
      input.accountId,
      `pay:${input.paymentId}`,
      JSON.stringify({
        payment_id: payment.id,
        razorpay_payment_id: input.paymentId,
        invoice_id: invoice?.id,
      }),
    ],
  );

  return {
    ok: true as const,
    already_processed: false as const,
    payment_id: payment.id,
    invoice_id: invoice?.id,
    subscription_id: sub?.id,
    plan_code: plan?.code,
  };
}

/** Demo checkout completion — still requires server-minted signature, not query params alone. */
export async function completeDemoCheckout(input: {
  accountId: string;
  orderId: string;
  verificationToken: string;
}) {
  const payment = await sqlOne<{
    id: string;
    verification_token: string | null;
    razorpay_order_id: string | null;
  }>(
    `select id, verification_token, razorpay_order_id from payments
     where account_id=$1 and razorpay_order_id=$2 and demo=true`,
    [input.accountId, input.orderId],
  );
  if (!payment || payment.verification_token !== input.verificationToken) {
    return { ok: false as const, error: "invalid_demo_checkout" };
  }
  const paymentId = `pay_demo_${randomBytes(8).toString("hex")}`;
  const signature = mintDemoPaymentSignature(input.orderId, paymentId);
  return verifyAndActivatePayment({
    accountId: input.accountId,
    orderId: input.orderId,
    paymentId,
    signature,
    verificationToken: input.verificationToken,
  });
}

export async function markPaymentFailed(input: {
  accountId: string;
  orderId: string;
  reason?: string;
}) {
  await sql(
    `update payments set status='failed', failure_reason=$3, updated_at=now()
     where account_id=$1 and razorpay_order_id=$2 and status in ('created','pending','authorized')`,
    [input.accountId, input.orderId, input.reason || "payment_failed"],
  );
  await sql(
    `update subscriptions set status='cancelled', cancelled_at=now(), updated_at=now()
     where account_id=$1 and status='pending'
       and id in (select subscription_id from payments where razorpay_order_id=$2)`,
    [input.accountId, input.orderId],
  );
  await sql(
    `insert into billing_events (account_id, event_type, payload)
     values ($1,'payment.failed',$2::jsonb)`,
    [input.accountId, JSON.stringify({ order_id: input.orderId, reason: input.reason })],
  );
  return { ok: true as const };
}

export async function changePlan(input: {
  accountId: string;
  planCode: string;
  billingCycle?: "monthly" | "yearly";
  immediate?: boolean;
}) {
  const current = await getActiveSubscription(input.accountId);
  const plan = await getPlanByCode(input.planCode);
  if (!plan) return { ok: false as const, error: "plan_not_found" };

  // Downgrade / upgrade: schedule or checkout. Never delete existing inventory.
  if (current?.status === "active" && current.plan_code === plan.code) {
    return { ok: true as const, unchanged: true as const };
  }

  // Paid plan change goes through checkout (server verify)
  return startCheckout({
    accountId: input.accountId,
    planCode: plan.code,
    billingCycle:
      input.billingCycle ||
      ((current?.billing_cycle as "monthly" | "yearly") || "monthly"),
  });
}

export async function cancelSubscription(accountId: string, atPeriodEnd = true) {
  const sub = await getActiveSubscription(accountId);
  if (!sub) return { ok: false as const, error: "no_subscription" };
  if (atPeriodEnd) {
    await sql(
      `update subscriptions set cancel_at_period_end=true, updated_at=now()
       where id=$1 and account_id=$2`,
      [sub.id, accountId],
    );
  } else {
    await sql(
      `update subscriptions set
         status='cancelled', cancelled_at=now(), cancel_at_period_end=false, updated_at=now()
       where id=$1 and account_id=$2`,
      [sub.id, accountId],
    );
    await sql(
      `update accounts set subscription_status='cancelled', updated_at=now() where id=$1`,
      [accountId],
    );
  }
  await sql(
    `insert into billing_events (account_id, event_type, payload)
     values ($1,'subscription.cancelled',$2::jsonb)`,
    [accountId, JSON.stringify({ subscription_id: sub.id, at_period_end: atPeriodEnd })],
  );
  return { ok: true as const };
}

export async function renewDueSubscriptions(limit = 20) {
  await ensureSeeded();
  const due = await sql<{ id: string; account_id: string; billing_cycle: "monthly" | "yearly" }>(
    `select id, account_id, billing_cycle from subscriptions
     where status='active'
       and cancel_at_period_end=false
       and current_period_end is not null
       and current_period_end <= now()
     order by current_period_end
     limit $1`,
    [limit],
  );
  let renewed = 0;
  for (const sub of due) {
    const start = new Date();
    const end = periodEnd(sub.billing_cycle, start);
    await sql(
      `update subscriptions set
         current_period_start=$3, current_period_end=$4, updated_at=now()
       where id=$1 and account_id=$2`,
      [sub.id, sub.account_id, start.toISOString(), end.toISOString()],
    );
    await sql(
      `insert into billing_events (account_id, event_type, payload, processed)
       values ($1,'subscription.renewed',$2::jsonb,true)`,
      [sub.account_id, JSON.stringify({ subscription_id: sub.id })],
    );
    renewed += 1;
  }

  // Expire cancelled-at-period-end
  await sql(
    `update subscriptions set status='expired', updated_at=now()
     where status='active' and cancel_at_period_end=true
       and current_period_end is not null and current_period_end <= now()`,
  );

  return { renewed, scanned: due.length };
}

export async function listPayments(accountId: string, limit = 50) {
  return sql(
    `select * from payments where account_id=$1 order by created_at desc limit $2`,
    [accountId, limit],
  );
}

export async function listInvoices(accountId: string, limit = 50) {
  return sql(
    `select * from invoices where account_id=$1 order by created_at desc limit $2`,
    [accountId, limit],
  );
}

export async function getInvoiceForAccount(accountId: string, invoiceId: string) {
  return sqlOne(
    `select * from invoices where account_id=$1 and id=$2`,
    [accountId, invoiceId],
  );
}

export async function ensureDemoSubscription(accountId: string, planCode = "growth") {
  await ensureSubscriptionPlans();
  const existing = await getActiveSubscription(accountId);
  if (existing) return existing;
  const plan = await getPlanByCode(planCode);
  if (!plan) return null;
  const start = new Date();
  const end = periodEnd("yearly", start);
  const row = await sqlOne(
    `insert into subscriptions
      (account_id, plan_id, status, billing_cycle, current_period_start, current_period_end, demo)
     values ($1,$2,'active','yearly',$3,$4,true)
     returning *`,
    [accountId, plan.id, start.toISOString(), end.toISOString()],
  );
  await sql(
    `update accounts set subscription_plan=$2, subscription_status='active' where id=$1`,
    [accountId, plan.code],
  );
  return row;
}

export { getPlanFeatures };
