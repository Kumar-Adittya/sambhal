import { ensureSeeded, sql } from "@/lib/db";
import type { EntitlementCheck } from "@/lib/billing/entitlements";
import type { PlanFeatureMap } from "@/lib/billing/plans";
import {
  canUseFeature,
  getTenantEntitlements,
  setTenantFeatureOverride,
  type TenantFeatureKey,
} from "@/lib/billing/tenant-entitlements";

/** Phase 8/9 feature keys used for plan + tenant governance. */
export const GOVERNED_FEATURES = [
  "microsite",
  "inventory",
  "lead_crm",
  "whatsapp_inbox",
  "whatsapp_bot",
  "whatsapp_campaigns",
  "call_campaigns",
  "agent_calling",
  "automated_voice_campaigns",
  "ivr_builder",
  "call_recordings",
  "call_analytics",
  "ad_manager",
  "meta_ads_publish",
  "meta_instagram_ads",
  "meta_ads_insights",
  "meta_creative_manager",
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

export async function getEffectiveFeatures(accountId: string) {
  const ent = await getTenantEntitlements(accountId);
  return {
    planCode: ent.planCode,
    status: ent.subscriptionStatus,
    lifecycle: ent.lifecycle,
    features: ent.features,
    planFeatures: ent.planFeatures,
    overrides: ent.overrides,
    rows: ent.rows,
    mutation_allowed: ent.mutation_allowed,
  };
}

export async function requireFeature(
  accountId: string,
  feature: GovernedFeature,
): Promise<EntitlementCheck & { features: PlanFeatureMap }> {
  const effective = await getEffectiveFeatures(accountId);
  const gate = await canUseFeature(accountId, feature);

  if (!gate.allowed) {
    await sql(
      `insert into feature_access_history (account_id, feature_key, action, detail)
       values ($1,$2,'access_denied',$3::jsonb)`,
      [
        accountId,
        feature,
        JSON.stringify({ plan: effective.planCode, lifecycle: effective.lifecycle }),
      ],
    ).catch(() => undefined);

    return {
      allowed: false,
      reason: gate.reason,
      upgrade_required: true,
      feature,
      planCode: effective.planCode,
      features: effective.planFeatures,
    };
  }

  return {
    allowed: true,
    features: effective.planFeatures,
    planCode: effective.planCode,
  };
}

export async function setAccountFeatureOverride(input: {
  accountId: string;
  featureKey: string;
  enabled?: boolean | null;
  limitValue?: number | null;
  expiresAt?: string | null;
  reason?: string;
  actorUserId?: string | null;
  reset?: boolean;
  mode?: "inherit" | "enabled" | "disabled" | "limit";
}) {
  return setTenantFeatureOverride({
    accountId: input.accountId,
    featureKey: input.featureKey,
    enabled: input.enabled,
    limitValue: input.limitValue,
    expiresAt: input.expiresAt,
    reason: input.reason,
    actorUserId: input.actorUserId,
    reset: input.reset,
    mode: input.mode,
  });
}

export async function listFeatureAccessHistory(accountId: string) {
  await ensureSeeded();
  return sql(
    `select id, feature_key, action, detail, actor_user_id, previous_value, new_value, reason, created_at
     from feature_access_history where account_id=$1
     order by created_at desc limit 100`,
    [accountId],
  );
}

export type { TenantFeatureKey };
