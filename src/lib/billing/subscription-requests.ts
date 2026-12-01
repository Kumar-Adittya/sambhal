import { ensureSeeded, sql, sqlOne, withTransaction } from "@/lib/db";
import { ensureSubscriptionPlans, getPlanByCode } from "@/lib/billing/plans";
import { recordSubscriptionAudit } from "@/lib/billing/audit";

export type RequestStatus =
  | "pending"
  | "under_review"
  | "approved"
  | "rejected"
  | "cancelled";

export type RequestType = "new" | "upgrade" | "downgrade" | "renew" | "extend";

function inferRequestType(current: string | null | undefined, requested: string): RequestType {
  const order = ["starter", "growth", "business", "enterprise"];
  const a = order.indexOf((current || "starter").toLowerCase());
  const b = order.indexOf(requested.toLowerCase());
  if (a < 0 || b < 0) return "new";
  if (b > a) return "upgrade";
  if (b < a) return "downgrade";
  return "renew";
}

export async function listDealerSubscriptionRequests(accountId: string) {
  await ensureSeeded();
  return sql(
    `select * from subscription_requests
     where account_id=$1
     order by created_at desc
     limit 50`,
    [accountId],
  );
}

export async function createSubscriptionRequest(input: {
  accountId: string;
  userId: string;
  requestedPlanCode: string;
  billingCycle?: "monthly" | "yearly";
  paymentReference?: string | null;
  paymentMethodHint?: "upi" | "bank_transfer" | "cash" | "other" | null;
  dealerNotes?: string | null;
}) {
  await ensureSeeded();
  await ensureSubscriptionPlans();
  const plan = await getPlanByCode(input.requestedPlanCode);
  if (!plan || !plan.active) {
    return { ok: false as const, error: "invalid_plan" };
  }

  const account = await sqlOne<{
    subscription_plan: string | null;
    subscription_status: string | null;
  }>(`select subscription_plan, subscription_status from accounts where id=$1`, [
    input.accountId,
  ]);

  const open = await sqlOne(
    `select id from subscription_requests
     where account_id=$1 and status in ('pending','under_review')`,
    [input.accountId],
  );
  if (open) {
    return { ok: false as const, error: "open_request_exists", request_id: (open as { id: string }).id };
  }

  const requestType = inferRequestType(account?.subscription_plan, plan.code);
  const amount =
    (input.billingCycle || "monthly") === "yearly"
      ? Number(plan.price_inr_yearly)
      : Number(plan.price_inr_monthly);

  const row = await sqlOne<{ id: string }>(
    `insert into subscription_requests
       (account_id, requested_plan_code, current_plan_code, request_type, billing_cycle,
        status, payment_reference, payment_method_hint, dealer_notes, amount_quoted_inr, created_by)
     values ($1,$2,$3,$4,$5,'pending',$6,$7,$8,$9,$10)
     returning id`,
    [
      input.accountId,
      plan.code,
      account?.subscription_plan || null,
      requestType,
      input.billingCycle || "monthly",
      input.paymentReference || null,
      input.paymentMethodHint || null,
      input.dealerNotes || null,
      amount || null,
      input.userId,
    ],
  );

  await recordSubscriptionAudit({
    accountId: input.accountId,
    actorUserId: input.userId,
    action: "subscription_request.created",
    entityType: "subscription_request",
    entityId: row?.id,
    newValue: {
      requested_plan_code: plan.code,
      request_type: requestType,
      status: "pending",
    },
    reason: input.dealerNotes,
  });

  // Never activates features — request stays pending until Super Admin approval.
  return { ok: true as const, request: row, activates_features: false as const };
}

export async function cancelSubscriptionRequest(input: {
  accountId: string;
  requestId: string;
  userId: string;
}) {
  await ensureSeeded();
  const existing = await sqlOne<{ id: string; status: string; account_id: string }>(
    `select id, status, account_id from subscription_requests where id=$1 and account_id=$2`,
    [input.requestId, input.accountId],
  );
  if (!existing) return { ok: false as const, error: "not_found" };
  if (!["pending", "under_review"].includes(existing.status)) {
    return { ok: false as const, error: "not_cancellable" };
  }

  await sql(
    `update subscription_requests set status='cancelled', updated_at=now()
     where id=$1 and account_id=$2`,
    [input.requestId, input.accountId],
  );
  await recordSubscriptionAudit({
    accountId: input.accountId,
    actorUserId: input.userId,
    action: "subscription_request.cancelled",
    entityType: "subscription_request",
    entityId: input.requestId,
    previousValue: { status: existing.status },
    newValue: { status: "cancelled" },
  });
  return { ok: true as const };
}

export async function listAdminSubscriptionRequests(filters?: {
  q?: string;
  status?: string;
  plan?: string;
  limit?: number;
}) {
  await ensureSeeded();
  const params: unknown[] = [];
  let where = "where 1=1";
  if (filters?.status) {
    params.push(filters.status);
    where += ` and r.status=$${params.length}`;
  }
  if (filters?.plan) {
    params.push(filters.plan);
    where += ` and r.requested_plan_code=$${params.length}`;
  }
  if (filters?.q) {
    params.push(`%${filters.q.toLowerCase()}%`);
    where += ` and (
      lower(a.slug) like $${params.length}
      or lower(coalesce(dp.business_name,'')) like $${params.length}
      or lower(coalesce(a.owner_email,'')) like $${params.length}
    )`;
  }
  params.push(filters?.limit ?? 100);
  return sql(
    `select r.*, a.slug, a.owner_email, a.subscription_plan, a.subscription_status,
            dp.business_name
     from subscription_requests r
     join accounts a on a.id = r.account_id
     left join dealer_profiles dp on dp.account_id = a.id
     ${where}
     order by r.created_at desc
     limit $${params.length}`,
    params,
  );
}

export async function markRequestUnderReview(input: {
  requestId: string;
  actorUserId: string;
  remarks?: string | null;
}) {
  await ensureSeeded();
  const req = await sqlOne<{
    id: string;
    account_id: string;
    status: string;
  }>(`select id, account_id, status from subscription_requests where id=$1`, [input.requestId]);
  if (!req) return { ok: false as const, error: "not_found" };
  if (!["pending", "under_review"].includes(req.status)) {
    return { ok: false as const, error: "invalid_status" };
  }
  await sql(
    `update subscription_requests set
       status='under_review',
       admin_remarks=coalesce($3, admin_remarks),
       reviewed_by=$2,
       updated_at=now()
     where id=$1`,
    [input.requestId, input.actorUserId, input.remarks || null],
  );
  await recordSubscriptionAudit({
    accountId: req.account_id,
    actorUserId: input.actorUserId,
    action: "subscription_request.under_review",
    entityType: "subscription_request",
    entityId: req.id,
    previousValue: { status: req.status },
    newValue: { status: "under_review" },
    reason: input.remarks,
  });
  return { ok: true as const };
}

export async function rejectSubscriptionRequest(input: {
  requestId: string;
  actorUserId: string;
  remarks?: string | null;
}) {
  await ensureSeeded();
  const req = await sqlOne<{ id: string; account_id: string; status: string }>(
    `select id, account_id, status from subscription_requests where id=$1`,
    [input.requestId],
  );
  if (!req) return { ok: false as const, error: "not_found" };
  if (!["pending", "under_review"].includes(req.status)) {
    return { ok: false as const, error: "already_closed" };
  }
  await sql(
    `update subscription_requests set
       status='rejected',
       admin_remarks=coalesce($3, admin_remarks),
       reviewed_by=$2,
       reviewed_at=now(),
       updated_at=now()
     where id=$1 and status in ('pending','under_review')`,
    [input.requestId, input.actorUserId, input.remarks || null],
  );
  await recordSubscriptionAudit({
    accountId: req.account_id,
    actorUserId: input.actorUserId,
    action: "subscription_request.rejected",
    entityType: "subscription_request",
    entityId: req.id,
    previousValue: { status: req.status },
    newValue: { status: "rejected" },
    reason: input.remarks,
  });
  return { ok: true as const };
}

/**
 * Approve a subscription request and activate/adjust the subscription.
 * Uses a transaction. Duplicate approval is rejected.
 * Does NOT invent payment verification — caller may attach a verified payment first.
 */
export async function approveSubscriptionRequest(input: {
  requestId: string;
  actorUserId: string;
  remarks?: string | null;
  startsAt?: string | null;
  expiresAt?: string | null;
  requireVerifiedPayment?: boolean;
}) {
  await ensureSeeded();
  await ensureSubscriptionPlans();

  return withTransaction(async (tx) => {
    const request = await tx.sqlOne<{
      id: string;
      account_id: string;
      status: string;
      requested_plan_code: string;
      billing_cycle: string;
      starts_at: string | null;
      expires_at: string | null;
    }>(
      `select id, account_id, status, requested_plan_code, billing_cycle, starts_at, expires_at
       from subscription_requests where id=$1`,
      [input.requestId],
    );

    if (!request) return { ok: false as const, error: "not_found" };
    if (!["pending", "under_review"].includes(request.status)) {
      return { ok: false as const, error: "duplicate_or_closed" };
    }

    if (input.requireVerifiedPayment) {
      const paid = await tx.sqlOne(
        `select id from manual_payment_records
         where subscription_request_id=$1 and verification_status='verified' limit 1`,
        [request.id],
      );
      if (!paid) return { ok: false as const, error: "payment_not_verified" };
    }

    const plan = await tx.sqlOne<{ id: string; code: string }>(
      `select id, code from subscription_plans where code=$1`,
      [request.requested_plan_code],
    );
    if (!plan) return { ok: false as const, error: "plan_not_found" };

    const start = input.startsAt
      ? new Date(input.startsAt)
      : request.starts_at
        ? new Date(request.starts_at)
        : new Date();
    let end: Date;
    if (input.expiresAt) end = new Date(input.expiresAt);
    else if (request.expires_at) end = new Date(request.expires_at);
    else {
      end = new Date(start);
      if (request.billing_cycle === "yearly") end.setFullYear(end.getFullYear() + 1);
      else end.setMonth(end.getMonth() + 1);
    }

    await tx.sql(
      `update subscriptions set status='cancelled', cancelled_at=now(), updated_at=now()
       where account_id=$1 and status in ('trialing','active','past_due','pending','paused','suspended')`,
      [request.account_id],
    );

    const sub = await tx.sqlOne<{ id: string }>(
      `insert into subscriptions
         (account_id, plan_id, status, billing_cycle, current_period_start, current_period_end, demo, meta)
       values ($1,$2,'active',$3,$4,$5,false,$6::jsonb)
       returning id`,
      [
        request.account_id,
        plan.id,
        request.billing_cycle,
        start.toISOString(),
        end.toISOString(),
        JSON.stringify({
          manual_approval: true,
          request_id: request.id,
          actor_user_id: input.actorUserId,
        }),
      ],
    );

    await tx.sql(
      `update accounts set
         subscription_plan=$2,
         subscription_status='active',
         status=case when status in ('onboarding','pending','trialing','cancelled') then 'active' else status end,
         updated_at=now()
       where id=$1`,
      [request.account_id, plan.code],
    );

    const updated = await tx.sqlOne<{ id: string }>(
      `update subscription_requests set
         status='approved',
         admin_remarks=coalesce($3, admin_remarks),
         reviewed_by=$2,
         reviewed_at=now(),
         starts_at=$4::timestamptz,
         expires_at=$5::timestamptz,
         approved_subscription_id=$6::uuid,
         updated_at=now()
       where id=$1 and status in ('pending','under_review')
       returning id`,
      [
        request.id,
        input.actorUserId,
        input.remarks || null,
        start.toISOString(),
        end.toISOString(),
        sub?.id || null,
      ],
    );
    if (!updated) return { ok: false as const, error: "duplicate_or_closed" };

    await tx.sql(
      `insert into billing_events (account_id, event_type, payload, processed)
       values ($1,'subscription.request_approved',$2::jsonb,true)`,
      [
        request.account_id,
        JSON.stringify({
          request_id: request.id,
          subscription_id: sub?.id,
          plan: plan.code,
        }),
      ],
    );

    await tx.sql(
      `insert into subscription_audit_logs
         (account_id, actor_user_id, action, entity_type, entity_id, previous_value, new_value, reason)
       values ($1::uuid,$2::uuid,'subscription_request.approved','subscription_request',$3::uuid,
               $4::jsonb,$5::jsonb,$6)`,
      [
        request.account_id,
        input.actorUserId,
        request.id,
        JSON.stringify({ status: request.status }),
        JSON.stringify({
          status: "approved",
          subscription_id: sub?.id,
          plan: plan.code,
          starts_at: start.toISOString(),
          expires_at: end.toISOString(),
        }),
        input.remarks || null,
      ],
    );

    return {
      ok: true as const,
      subscription_id: sub?.id,
      plan_code: plan.code,
      starts_at: start.toISOString(),
      expires_at: end.toISOString(),
    };
  });
}

export async function recordManualPayment(input: {
  accountId: string;
  actorUserId: string;
  amountInr: number;
  paymentMethod: "upi" | "bank_transfer" | "cash" | "other";
  transactionReference?: string | null;
  paymentDate?: string | null;
  subscriptionRequestId?: string | null;
  subscriptionId?: string | null;
  internalRemarks?: string | null;
  verificationStatus?: "unverified" | "verified" | "rejected";
}) {
  await ensureSeeded();
  if (!(input.amountInr > 0)) return { ok: false as const, error: "invalid_amount" };

  const status = input.verificationStatus || "unverified";
  const row = await sqlOne<{ id: string }>(
    `insert into manual_payment_records
       (account_id, subscription_request_id, subscription_id, amount_inr, payment_method,
        transaction_reference, payment_date, verification_status, verified_by, verified_at,
        internal_remarks, created_by)
     values (
       $1::uuid, $2::uuid, $3::uuid, $4, $5, $6, $7::date, $8,
       case when $8='verified' then $9::uuid else null end,
       case when $8='verified' then now() else null end,
       $10, $9::uuid
     )
     returning id`,
    [
      input.accountId,
      input.subscriptionRequestId || null,
      input.subscriptionId || null,
      input.amountInr,
      input.paymentMethod,
      input.transactionReference || null,
      input.paymentDate || null,
      status,
      input.actorUserId,
      input.internalRemarks || null,
    ],
  );

  await recordSubscriptionAudit({
    accountId: input.accountId,
    actorUserId: input.actorUserId,
    action: "manual_payment.recorded",
    entityType: "manual_payment",
    entityId: row?.id,
    newValue: {
      amount_inr: input.amountInr,
      payment_method: input.paymentMethod,
      verification_status: status,
      transaction_reference: input.transactionReference || null,
    },
    reason: input.internalRemarks,
  });

  return { ok: true as const, payment_id: row?.id };
}

export async function verifyManualPayment(input: {
  paymentId: string;
  actorUserId: string;
  status: "verified" | "rejected";
  remarks?: string | null;
}) {
  await ensureSeeded();
  const existing = await sqlOne<{
    id: string;
    account_id: string;
    verification_status: string;
  }>(`select id, account_id, verification_status from manual_payment_records where id=$1`, [
    input.paymentId,
  ]);
  if (!existing) return { ok: false as const, error: "not_found" };

  await sql(
    `update manual_payment_records set
       verification_status=$2,
       verified_by=$3,
       verified_at=now(),
       internal_remarks=coalesce($4, internal_remarks),
       updated_at=now()
     where id=$1`,
    [input.paymentId, input.status, input.actorUserId, input.remarks || null],
  );

  await recordSubscriptionAudit({
    accountId: existing.account_id,
    actorUserId: input.actorUserId,
    action: `manual_payment.${input.status}`,
    entityType: "manual_payment",
    entityId: existing.id,
    previousValue: { verification_status: existing.verification_status },
    newValue: { verification_status: input.status },
    reason: input.remarks,
  });

  return { ok: true as const };
}

export async function adminSetSubscriptionLifecycle(input: {
  accountId: string;
  actorUserId: string;
  action: "extend" | "upgrade" | "downgrade" | "suspend" | "deactivate" | "reactivate";
  planCode?: string;
  expiresAt?: string | null;
  reason?: string | null;
}) {
  await ensureSeeded();
  await ensureSubscriptionPlans();

  return withTransaction(async (tx) => {
    const sub = await tx.sqlOne<{
      id: string;
      status: string;
      plan_id: string;
      current_period_end: string | null;
    }>(
      `select id, status, plan_id, current_period_end from subscriptions
       where account_id=$1
       order by created_at desc limit 1`,
      [input.accountId],
    );

    const previous = {
      subscription_id: sub?.id,
      status: sub?.status,
      plan_id: sub?.plan_id,
      current_period_end: sub?.current_period_end,
    };

    if (input.action === "suspend") {
      if (sub) {
        await tx.sql(
          `update subscriptions set status='suspended', updated_at=now() where id=$1`,
          [sub.id],
        );
      }
      await tx.sql(
        `update accounts set status='suspended', subscription_status='suspended',
           suspended_reason=$2, updated_at=now() where id=$1`,
        [input.accountId, input.reason || "admin_suspend"],
      );
    } else if (input.action === "deactivate") {
      if (sub) {
        await tx.sql(
          `update subscriptions set status='cancelled', cancelled_at=now(), updated_at=now() where id=$1`,
          [sub.id],
        );
      }
      await tx.sql(
        `update accounts set subscription_status='cancelled', updated_at=now() where id=$1`,
        [input.accountId],
      );
    } else if (input.action === "reactivate") {
      if (sub) {
        await tx.sql(
          `update subscriptions set status='active', updated_at=now() where id=$1`,
          [sub.id],
        );
      }
      await tx.sql(
        `update accounts set status='active', subscription_status='active',
           suspended_reason=null, updated_at=now() where id=$1`,
        [input.accountId],
      );
    } else if (input.action === "extend") {
      if (!sub) return { ok: false as const, error: "no_subscription" };
      const end = input.expiresAt
        ? new Date(input.expiresAt)
        : new Date(sub.current_period_end || Date.now());
      if (!input.expiresAt) end.setMonth(end.getMonth() + 1);
      await tx.sql(
        `update subscriptions set current_period_end=$2::timestamptz, status='active', updated_at=now()
         where id=$1`,
        [sub.id, end.toISOString()],
      );
      await tx.sql(
        `update accounts set subscription_status='active', status='active', updated_at=now() where id=$1`,
        [input.accountId],
      );
    } else if (input.action === "upgrade" || input.action === "downgrade") {
      if (!input.planCode) return { ok: false as const, error: "plan_required" };
      const plan = await tx.sqlOne<{ id: string; code: string }>(
        `select id, code from subscription_plans where code=$1`,
        [input.planCode],
      );
      if (!plan) return { ok: false as const, error: "plan_not_found" };
      if (sub) {
        await tx.sql(
          `update subscriptions set plan_id=$2, status='active', updated_at=now()
           where id=$1`,
          [sub.id, plan.id],
        );
        if (input.expiresAt) {
          await tx.sql(
            `update subscriptions set current_period_end=$2::timestamptz where id=$1`,
            [sub.id, input.expiresAt],
          );
        }
      } else {
        const start = new Date();
        const end = input.expiresAt
          ? new Date(input.expiresAt)
          : new Date(start.getTime());
        if (!input.expiresAt) end.setMonth(end.getMonth() + 1);
        await tx.sql(
          `insert into subscriptions
             (account_id, plan_id, status, billing_cycle, current_period_start, current_period_end, demo, meta)
           values ($1,$2,'active','monthly',$3,$4,false,$5::jsonb)`,
          [
            input.accountId,
            plan.id,
            start.toISOString(),
            end.toISOString(),
            JSON.stringify({ manual: true, action: input.action }),
          ],
        );
      }
      await tx.sql(
        `update accounts set subscription_plan=$2, subscription_status='active',
           status='active', updated_at=now() where id=$1`,
        [input.accountId, plan.code],
      );
    }

    await tx.sql(
      `insert into subscription_audit_logs
         (account_id, actor_user_id, action, entity_type, entity_id, previous_value, new_value, reason)
       values ($1::uuid,$2::uuid,$3,'subscription',$4::uuid,$5::jsonb,$6::jsonb,$7)`,
      [
        input.accountId,
        input.actorUserId,
        `subscription.${input.action}`,
        sub?.id || null,
        JSON.stringify(previous),
        JSON.stringify({
          action: input.action,
          plan_code: input.planCode || null,
          expires_at: input.expiresAt || null,
        }),
        input.reason || null,
      ],
    );

    return { ok: true as const };
  });
}
