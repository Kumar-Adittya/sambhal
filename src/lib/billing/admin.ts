import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { ensureSubscriptionPlans, upsertPlanFeature } from "@/lib/billing/plans";

export async function getBillingAdminOverview() {
  await ensureSeeded();
  await ensureSubscriptionPlans();

  const kpis = await sqlOne<{
    active_subs: number;
    past_due: number;
    expired: number;
    failed_payments: number;
    mrr: number;
  }>(
    `select
       (select count(*)::int from subscriptions where status='active') as active_subs,
       (select count(*)::int from subscriptions where status='past_due') as past_due,
       (select count(*)::int from subscriptions where status in ('expired','cancelled')) as expired,
       (select count(*)::int from payments where status='failed'
          and created_at > now() - interval '30 days') as failed_payments,
       (
         select coalesce(sum(
           case when s.billing_cycle='yearly' then p.price_inr_yearly/12.0 else p.price_inr_monthly end
         ),0)::float
         from subscriptions s
         join subscription_plans p on p.id = s.plan_id
         where s.status='active' and s.demo=false
       ) as mrr`,
  );

  const mrr = Number(kpis?.mrr || 0);
  return {
    active_subscriptions: kpis?.active_subs || 0,
    past_due: kpis?.past_due || 0,
    expired_or_cancelled: kpis?.expired || 0,
    failed_payments_30d: kpis?.failed_payments || 0,
    mrr,
    arr: mrr * 12,
  };
}

export async function listSubscribers(limit = 100) {
  return sql(
    `select s.*, p.code as plan_code, p.name as plan_name, a.slug, a.owner_email, a.is_demo,
            dp.business_name
     from subscriptions s
     join subscription_plans p on p.id = s.plan_id
     join accounts a on a.id = s.account_id
     left join dealer_profiles dp on dp.account_id = a.id
     order by s.created_at desc
     limit $1`,
    [limit],
  );
}

export async function listAllPlansAdmin() {
  await ensureSubscriptionPlans();
  const plans = await sql<{
    id: string;
    code: string;
    name: string;
    description: string | null;
    price_inr_monthly: number;
    price_inr_yearly: number;
    active: boolean;
    is_public: boolean;
    is_custom: boolean;
    sort_order: number;
  }>(`select * from subscription_plans order by sort_order`);
  const features = await sql<{
    plan_id: string;
    feature_key: string;
    feature_value: string;
    value_type: string;
  }>(`select * from plan_features`);
  return plans.map((p) => ({
    ...p,
    features: features.filter((f) => f.plan_id === p.id),
  }));
}

export async function updatePlanPricing(input: {
  planId: string;
  priceMonthly?: number;
  priceYearly?: number;
  name?: string;
  description?: string;
  active?: boolean;
  isPublic?: boolean;
}) {
  await sql(
    `update subscription_plans set
       price_inr_monthly = coalesce($2, price_inr_monthly),
       price_inr_yearly = coalesce($3, price_inr_yearly),
       name = coalesce($4, name),
       description = coalesce($5, description),
       active = coalesce($6, active),
       is_public = coalesce($7, is_public),
       updated_at = now()
     where id=$1`,
    [
      input.planId,
      input.priceMonthly ?? null,
      input.priceYearly ?? null,
      input.name ?? null,
      input.description ?? null,
      input.active ?? null,
      input.isPublic ?? null,
    ],
  );
  return sqlOne(`select * from subscription_plans where id=$1`, [input.planId]);
}

export async function updatePlanFeatureAdmin(
  planId: string,
  featureKey: string,
  featureValue: string | number | boolean,
) {
  await upsertPlanFeature(planId, featureKey, featureValue);
  return { ok: true as const };
}

export async function manualSubscriptionAdjust(input: {
  accountId: string;
  planCode: string;
  status: "active" | "paused" | "cancelled" | "expired";
  actorUserId?: string | null;
  note?: string;
}) {
  const plan = await sqlOne<{ id: string; code: string }>(
    `select id, code from subscription_plans where code=$1`,
    [input.planCode],
  );
  if (!plan) return { ok: false as const, error: "plan_not_found" };

  await sql(
    `update subscriptions set status='cancelled', cancelled_at=now(), updated_at=now()
     where account_id=$1 and status in ('trialing','active','past_due','pending','paused')`,
    [input.accountId],
  );

  const start = new Date();
  const end = new Date(start);
  end.setMonth(end.getMonth() + 1);
  const sub = await sqlOne<{ id: string }>(
    `insert into subscriptions
      (account_id, plan_id, status, billing_cycle, current_period_start, current_period_end, demo, meta)
     values ($1,$2,$3,'monthly',$4,$5,false,$6::jsonb)
     returning id`,
    [
      input.accountId,
      plan.id,
      input.status,
      start.toISOString(),
      end.toISOString(),
      JSON.stringify({
        manual: true,
        note: input.note || null,
        actor_user_id: input.actorUserId || null,
      }),
    ],
  );

  await sql(
    `update accounts set
       subscription_plan=$2,
       subscription_status=$3,
       status=case when $3='active' then 'active' when $3='cancelled' then 'cancelled' else status end,
       updated_at=now()
     where id=$1`,
    [input.accountId, plan.code, input.status],
  );

  await sql(
    `insert into billing_events (account_id, event_type, payload, processed)
     values ($1,'subscription.manual_adjust',$2::jsonb,true)`,
    [
      input.accountId,
      JSON.stringify({
        subscription_id: sub?.id,
        plan: plan.code,
        status: input.status,
        note: input.note,
        actor_user_id: input.actorUserId,
      }),
    ],
  );

  return { ok: true as const, subscription_id: sub?.id };
}

export async function setAccountSuspended(
  accountId: string,
  suspended: boolean,
  reason?: string,
) {
  if (suspended) {
    await sql(
      `update accounts set status='suspended', suspended_reason=$2, updated_at=now()
       where id=$1`,
      [accountId, reason || "admin_suspend"],
    );
  } else {
    await sql(
      `update accounts set status='active', suspended_reason=null, updated_at=now()
       where id=$1`,
      [accountId],
    );
  }
  await sql(
    `insert into billing_events (account_id, event_type, payload, processed)
     values ($1,$2,$3::jsonb,true)`,
    [
      accountId,
      suspended ? "account.suspended" : "account.reactivated",
      JSON.stringify({ reason: reason || null }),
    ],
  );
  return { ok: true as const };
}

export async function upsertCoupon(input: {
  code: string;
  percentOff?: number | null;
  amountOffInr?: number | null;
  description?: string;
  maxRedemptions?: number | null;
  expiresAt?: string | null;
  active?: boolean;
}) {
  const row = await sqlOne(
    `insert into billing_coupons
      (code, description, percent_off, amount_off_inr, max_redemptions, expires_at, active)
     values ($1,$2,$3,$4,$5,$6::timestamptz,coalesce($7,true))
     on conflict (code) do update set
       description = excluded.description,
       percent_off = excluded.percent_off,
       amount_off_inr = excluded.amount_off_inr,
       max_redemptions = excluded.max_redemptions,
       expires_at = excluded.expires_at,
       active = excluded.active,
       updated_at = now()
     returning *`,
    [
      input.code.toUpperCase(),
      input.description ?? null,
      input.percentOff ?? null,
      input.amountOffInr ?? null,
      input.maxRedemptions ?? null,
      input.expiresAt ?? null,
      input.active ?? true,
    ],
  );
  return row;
}
