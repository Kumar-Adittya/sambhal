import { ensureSeeded, sql } from "@/lib/db";
import { getAccountEntitlements, type EntitlementCheck } from "@/lib/billing/entitlements";
import type { PlanFeatureMap } from "@/lib/billing/plans";

/** Phase 8 feature keys used for plan + tenant governance. */
export const GOVERNED_FEATURES = [
  "microsite",
  "inventory",
  "lead_crm",
  "whatsapp_inbox",
  "whatsapp_bot",
  "whatsapp_campaigns",
  "ad_manager",
  "campaigns",
  "reports",
  "multi_agent",
  "multi_brand",
  "portal_integrations",
  "csv_import",
  "automations",
  "advanced_crm",
] as const;

export type GovernedFeature = (typeof GOVERNED_FEATURES)[number];

type OverrideRow = {
  feature_key: string;
  enabled: boolean | null;
  limit_value: number | null;
};

function featureEnabledFromPlan(features: PlanFeatureMap, key: string): boolean | number {
  const map: Record<string, boolean | number> = {
    microsite: features.microsite,
    inventory: features.inventory,
    lead_crm: features.lead_crm,
    whatsapp_inbox: features.whatsapp_inbox,
    whatsapp_bot: features.whatsapp_bot,
    whatsapp_campaigns: features.whatsapp_campaigns,
    ad_manager: features.ad_manager,
    campaigns: features.whatsapp_campaigns || features.campaign_analytics,
    reports: features.advanced_reports || features.report_export,
    multi_agent: features.max_agents > 1,
    multi_brand: features.multi_brand,
    portal_integrations: features.portal_integrations,
    csv_import: features.csv_import,
    automations: features.automations,
    advanced_crm: features.advanced_crm,
    max_agents: features.max_agents,
    max_listings: features.max_listings,
    max_brands: features.max_brands,
  };
  return map[key] ?? false;
}

export async function getEffectiveFeatures(accountId: string) {
  await ensureSeeded();
  const ent = await getAccountEntitlements(accountId);
  const overrides = await sql<OverrideRow>(
    `select feature_key, enabled, limit_value from account_feature_overrides where account_id=$1`,
    [accountId],
  );
  const byKey = Object.fromEntries(overrides.map((o) => [o.feature_key, o]));

  const effective: Record<string, boolean | number> = {};
  for (const key of GOVERNED_FEATURES) {
    const base = featureEnabledFromPlan(ent.features, key);
    const ov = byKey[key];
    if (ov?.enabled != null) effective[key] = ov.enabled;
    else effective[key] = Boolean(base);
  }
  // Limits
  for (const limitKey of ["max_agents", "max_listings", "max_brands"] as const) {
    const base = featureEnabledFromPlan(ent.features, limitKey);
    const ov = byKey[limitKey];
    effective[limitKey] = ov?.limit_value ?? (typeof base === "number" ? base : 1);
  }

  return {
    planCode: ent.planCode,
    status: ent.status,
    features: effective,
    planFeatures: ent.features,
    overrides,
  };
}

export async function requireFeature(
  accountId: string,
  feature: GovernedFeature,
): Promise<EntitlementCheck & { features: PlanFeatureMap }> {
  const effective = await getEffectiveFeatures(accountId);
  const ent = await getAccountEntitlements(accountId);
  const allowed = Boolean(effective.features[feature]);

  if (!allowed) {
    await sql(
      `insert into feature_access_history (account_id, feature_key, action, detail)
       values ($1,$2,'access_denied',$3::jsonb)`,
      [accountId, feature, JSON.stringify({ plan: effective.planCode })],
    ).catch(() => undefined);

    return {
      allowed: false,
      reason: `Feature "${feature}" is not enabled for this account. Upgrade or ask Super Admin.`,
      upgrade_required: true,
      feature,
      planCode: effective.planCode,
      features: ent.features,
    };
  }

  return {
    allowed: true,
    features: ent.features,
    planCode: effective.planCode,
  };
}

export async function setAccountFeatureOverride(input: {
  accountId: string;
  featureKey: string;
  enabled?: boolean | null;
  limitValue?: number | null;
  reason?: string;
  actorUserId?: string | null;
}) {
  await ensureSeeded();
  await sql(
    `insert into account_feature_overrides (account_id, feature_key, enabled, limit_value, reason, set_by_user_id)
     values ($1,$2,$3,$4,$5,$6)
     on conflict (account_id, feature_key) do update set
       enabled=excluded.enabled,
       limit_value=excluded.limit_value,
       reason=excluded.reason,
       set_by_user_id=excluded.set_by_user_id`,
    [
      input.accountId,
      input.featureKey,
      input.enabled ?? null,
      input.limitValue ?? null,
      input.reason ?? null,
      input.actorUserId ?? null,
    ],
  );

  const action =
    input.enabled === false ? "disabled" : input.limitValue != null ? "limit_changed" : "enabled";
  await sql(
    `insert into feature_access_history (account_id, feature_key, action, detail, actor_user_id)
     values ($1,$2,$3,$4::jsonb,$5)`,
    [
      input.accountId,
      input.featureKey,
      action,
      JSON.stringify({
        enabled: input.enabled,
        limit_value: input.limitValue,
        reason: input.reason,
      }),
      input.actorUserId ?? null,
    ],
  );
}

export async function listFeatureAccessHistory(accountId: string) {
  await ensureSeeded();
  return sql(
    `select id, feature_key, action, detail, actor_user_id, created_at
     from feature_access_history where account_id=$1
     order by created_at desc limit 100`,
    [accountId],
  );
}
