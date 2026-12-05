import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import type { PlanFeatureMap } from "@/lib/billing/plans";
import {
  canUseFeature,
  checkFeatureLimit,
  getFeatureLimit,
  getTenantEntitlements,
  resolvePlanSnapshot,
} from "@/lib/billing/tenant-entitlements";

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

export async function getAccountEntitlements(accountId: string) {
  await ensureSeeded();
  const snap = await resolvePlanSnapshot(accountId);
  return {
    planCode: snap.planCode,
    planId: snap.planId,
    subscriptionId: snap.subscriptionId,
    status: snap.status,
    features: snap.features,
    account: snap.account,
    currentPeriodEnd: snap.currentPeriodEnd,
  };
}

export { getTenantEntitlements, canUseFeature, getFeatureLimit, checkFeatureLimit };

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

/** Server-side entitlement gate using plan + tenant overrides. */
export async function requireFeature(
  accountId: string,
  feature: keyof PlanFeatureMap | string,
): Promise<EntitlementCheck> {
  const tenant = await getTenantEntitlements(accountId);
  const gate = await canUseFeature(accountId, String(feature));
  if (!gate.allowed) {
    return {
      allowed: false,
      reason: gate.reason,
      upgrade_required: true,
      feature: String(feature),
      planCode: gate.planCode,
      features: tenant.planFeatures,
    };
  }
  return {
    allowed: true,
    features: tenant.planFeatures,
    planCode: gate.planCode,
  };
}

export async function requireWithinLimit(
  accountId: string,
  limitKey: keyof PlanFeatureMap | string,
  used: number,
): Promise<EntitlementCheck> {
  const tenant = await getTenantEntitlements(accountId);
  const gate = await checkFeatureLimit(accountId, String(limitKey), used);
  if (!gate.allowed) {
    return {
      allowed: false,
      reason: gate.reason,
      upgrade_required: true,
      feature: String(limitKey),
      limit: gate.limit,
      used: gate.used,
      planCode: gate.planCode,
      features: tenant.planFeatures,
    };
  }
  return {
    allowed: true,
    features: tenant.planFeatures,
    planCode: gate.planCode,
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

/** Message blasts: WhatsApp still needs the WhatsApp campaign feature; SMS/email use the monthly campaign limit. */
export async function assertCanCreateMessageCampaign(
  accountId: string,
  channel: "whatsapp" | "email" | "sms",
) {
  if (channel === "whatsapp") return assertCanCreateCampaign(accountId);
  const usage = await getUsageSnapshot(accountId);
  return requireWithinLimit(accountId, "max_campaigns_per_month", usage.campaigns);
}

export async function assertCanUseAutomations(accountId: string) {
  return requireFeature(accountId, "automations");
}

export async function assertCanUsePortalIntegrations(accountId: string) {
  return requireFeature(accountId, "portal_integrations");
}
