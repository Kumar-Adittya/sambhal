import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import {
  DEFAULT_PLAN_FEATURES,
  ensureSubscriptionPlans,
  getPlanByCode,
  getPlanFeatures,
  type PlanFeatureMap,
} from "@/lib/billing/plans";

export type EntitlementCheck =
  | { allowed: true; features: PlanFeatureMap; planCode: string; usage?: Record<string, number> }
  | {
      allowed: false;
      reason: string;
      upgrade_required: true;
      feature: string;
      limit?: number;
      used?: number;
      planCode: string;
      features: PlanFeatureMap;
    };

async function resolvePlanForAccount(accountId: string) {
  await ensureSubscriptionPlans();
  const account = await sqlOne<{
    id: string;
    is_demo: boolean;
    subscription_plan: string | null;
    subscription_status: string | null;
    status: string;
  }>(
    `select id, is_demo, subscription_plan, subscription_status, status from accounts where id=$1`,
    [accountId],
  );

  const sub = await sqlOne<{
    id: string;
    plan_id: string;
    status: string;
    current_period_end: string | null;
  }>(
    `select id, plan_id, status, current_period_end from subscriptions
     where account_id=$1
       and status in ('trialing','active','past_due','paused')
     order by created_at desc limit 1`,
    [accountId],
  );

  if (sub) {
    const plan = await sqlOne<{ code: string }>(
      `select code from subscription_plans where id=$1`,
      [sub.plan_id],
    );
    const features = await getPlanFeatures(sub.plan_id);
    return {
      planCode: plan?.code || "starter",
      planId: sub.plan_id,
      subscriptionId: sub.id,
      status: sub.status,
      features,
      account,
    };
  }

  // Demo dealers keep Growth entitlements so existing features remain usable
  const code = account?.is_demo
    ? "growth"
    : (account?.subscription_plan || "starter").toLowerCase();
  const plan = await getPlanByCode(code);
  const features = plan
    ? await getPlanFeatures(plan.id)
    : { ...DEFAULT_PLAN_FEATURES.starter };
  return {
    planCode: plan?.code || "starter",
    planId: plan?.id || null,
    subscriptionId: null,
    status: account?.subscription_status || account?.status || "onboarding",
    features,
    account,
  };
}

export async function getAccountEntitlements(accountId: string) {
  await ensureSeeded();
  return resolvePlanForAccount(accountId);
}

export async function getUsageSnapshot(accountId: string) {
  await ensureSeeded();
  const period = new Date().toISOString().slice(0, 7);
  const [listings, agents, campaigns, portals, messages] = await Promise.all([
    sqlOne<{ c: number }>(
      `select count(*)::int as c from listings where account_id=$1 and active=true`,
      [accountId],
    ),
    sqlOne<{ c: number }>(
      `select count(*)::int as c from portal_users where account_id=$1 and active=true`,
      [accountId],
    ),
    sqlOne<{ c: number }>(
      `select count(*)::int as c from marketing_campaigns
       where account_id=$1 and created_at >= date_trunc('month', now())`,
      [accountId],
    ),
    sqlOne<{ c: number }>(
      `select count(*)::int as c from portal_accounts where account_id=$1`,
      [accountId],
    ).catch(() => ({ c: 0 })),
    sqlOne<{ quantity: number }>(
      `select quantity from usage_records
       where account_id=$1 and metric_key='whatsapp_messages' and period_ym=$2`,
      [accountId, period],
    ),
  ]);

  return {
    properties: listings?.c || 0,
    agents: agents?.c || 0,
    campaigns: campaigns?.c || 0,
    portal_integrations: portals?.c || 0,
    whatsapp_messages: messages?.quantity || 0,
    period_ym: period,
  };
}

export async function incrementUsage(
  accountId: string,
  metricKey: string,
  by = 1,
) {
  const period = new Date().toISOString().slice(0, 7);
  await sql(
    `insert into usage_records (account_id, metric_key, period_ym, quantity, updated_at)
     values ($1,$2,$3,$4,now())
     on conflict (account_id, metric_key, period_ym) do update set
       quantity = usage_records.quantity + excluded.quantity,
       updated_at = now()`,
    [accountId, metricKey, period, by],
  );
}

/** Server-side entitlement gate. Never rely on UI alone. */
export async function requireFeature(
  accountId: string,
  feature: keyof PlanFeatureMap,
): Promise<EntitlementCheck> {
  const ent = await getAccountEntitlements(accountId);
  const features = ent.features;
  const value = features[feature];

  if (typeof value === "boolean") {
    if (!value) {
      return {
        allowed: false,
        reason: `${feature} is not included in your ${ent.planCode} plan`,
        upgrade_required: true,
        feature,
        planCode: ent.planCode,
        features,
      };
    }
    return { allowed: true, features, planCode: ent.planCode };
  }

  return { allowed: true, features, planCode: ent.planCode };
}

export async function requireWithinLimit(
  accountId: string,
  limitKey: keyof PlanFeatureMap,
  used: number,
): Promise<EntitlementCheck> {
  const ent = await getAccountEntitlements(accountId);
  const limit = Number(ent.features[limitKey]);
  if (!Number.isFinite(limit)) {
    return { allowed: true, features: ent.features, planCode: ent.planCode };
  }
  // Downgrade-safe: existing data is never deleted; only block new creates when over limit
  if (used >= limit) {
    return {
      allowed: false,
      reason: `Limit reached for ${String(limitKey)} (${used}/${limit}). Upgrade to add more.`,
      upgrade_required: true,
      feature: String(limitKey),
      limit,
      used,
      planCode: ent.planCode,
      features: ent.features,
    };
  }
  return {
    allowed: true,
    features: ent.features,
    planCode: ent.planCode,
    usage: { [String(limitKey)]: used },
  };
}

export async function assertCanCreateListing(accountId: string) {
  const usage = await getUsageSnapshot(accountId);
  return requireWithinLimit(accountId, "max_listings", usage.properties);
}

export async function assertCanCreateCampaign(accountId: string) {
  const feat = await requireFeature(accountId, "whatsapp_campaigns");
  if (!feat.allowed) return feat;
  const usage = await getUsageSnapshot(accountId);
  return requireWithinLimit(accountId, "max_campaigns_per_month", usage.campaigns);
}

export async function assertCanUseAutomations(accountId: string) {
  return requireFeature(accountId, "automations");
}

export async function assertCanUsePortalIntegrations(accountId: string) {
  return requireFeature(accountId, "portal_integrations");
}
