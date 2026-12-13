import { ensureSeeded, sql, sqlOne, withTransaction } from "@/lib/db";
import {
  DEFAULT_PLAN_FEATURES,
  ensureSubscriptionPlans,
  getPlanByCode,
  getPlanFeatures,
  type PlanFeatureMap,
} from "@/lib/billing/plans";
import { recordSubscriptionAudit } from "@/lib/billing/audit";

/** Features / limits that Super Admin can override per tenant. */
export const TENANT_FEATURE_KEYS = [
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
  /** Phase 9F granular Meta Ads controls (default from ad_manager via planValue). */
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
  "max_agents",
  "max_listings",
  "max_brands",
  "max_messages_per_month",
  "max_campaigns_per_month",
] as const;

export type TenantFeatureKey = (typeof TENANT_FEATURE_KEYS)[number];

export type OverrideMode = "inherit" | "enabled" | "disabled" | "limit";

export type EntitlementSource = "plan" | "override" | "temporary_override" | "demo_fallback";

export type FeatureEntitlementRow = {
  feature_key: string;
  plan_default: boolean | number;
  override_mode: OverrideMode;
  override_enabled: boolean | null;
  override_limit: number | null;
  expires_at: string | null;
  effective: boolean | number;
  source: EntitlementSource;
  expired_override: boolean;
};

type OverrideRow = {
  feature_key: string;
  enabled: boolean | null;
  limit_value: number | null;
  expires_at: string | null;
  reason: string | null;
  set_by_user_id: string | null;
  updated_at: string | null;
};

export type SubscriptionLifecycle =
  | "pending_approval"
  | "active"
  | "expiring_soon"
  | "expired"
  | "suspended"
  | "cancelled"
  | "trialing"
  | "none";

const EXPIRING_SOON_DAYS = 14;

function planValue(features: PlanFeatureMap, key: string): boolean | number {
  const map: Record<string, boolean | number> = {
    microsite: features.microsite,
    inventory: features.inventory,
    lead_crm: features.lead_crm,
    whatsapp_inbox: features.whatsapp_inbox,
    whatsapp_bot: features.whatsapp_bot,
    whatsapp_campaigns: features.whatsapp_campaigns,
    call_campaigns: features.call_campaigns,
    agent_calling: features.agent_calling,
    automated_voice_campaigns: features.automated_voice_campaigns,
    ivr_builder: features.ivr_builder,
    call_recordings: features.call_recordings,
    call_analytics: features.call_analytics,
    ad_manager: features.ad_manager,
    meta_ads_publish: features.ad_manager,
    meta_instagram_ads: features.ad_manager,
    meta_ads_insights: features.ad_manager,
    meta_creative_manager: features.ad_manager,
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
    max_messages_per_month: features.max_messages_per_month,
    max_campaigns_per_month: features.max_campaigns_per_month,
  };
  return map[key] ?? false;
}

function isLimitKey(key: string) {
  return key.startsWith("max_");
}

function overrideActive(ov: OverrideRow | undefined, now = Date.now()) {
  if (!ov) return false;
  if (ov.expires_at && new Date(ov.expires_at).getTime() <= now) return false;
  return true;
}

export async function resolvePlanSnapshot(accountId: string) {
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
    current_period_start: string | null;
    current_period_end: string | null;
  }>(
    `select id, plan_id, status, current_period_start, current_period_end from subscriptions
     where account_id=$1
       and status in ('trialing','active','past_due','paused','suspended')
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
      currentPeriodStart: sub.current_period_start,
      currentPeriodEnd: sub.current_period_end,
      features,
      account,
    };
  }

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
    currentPeriodStart: null as string | null,
    currentPeriodEnd: null as string | null,
    features,
    account,
    demoFallback: Boolean(account?.is_demo),
  };
}

export function computeLifecycle(input: {
  accountStatus?: string | null;
  subscriptionStatus?: string | null;
  periodEnd?: string | null;
  hasOpenRequest?: boolean;
}): SubscriptionLifecycle {
  if (input.accountStatus === "suspended" || input.subscriptionStatus === "suspended") {
    return "suspended";
  }
  if (input.subscriptionStatus === "cancelled") return "cancelled";
  if (input.subscriptionStatus === "expired") return "expired";
  if (input.subscriptionStatus === "trialing") return "trialing";
  if (
    input.subscriptionStatus === "active" ||
    input.subscriptionStatus === "past_due" ||
    input.subscriptionStatus === "paused"
  ) {
    if (input.periodEnd) {
      const end = new Date(input.periodEnd).getTime();
      const now = Date.now();
      if (end <= now) return "expired";
      const soon = EXPIRING_SOON_DAYS * 24 * 60 * 60 * 1000;
      if (end - now <= soon) return "expiring_soon";
    }
    return "active";
  }
  if (input.hasOpenRequest) return "pending_approval";
  return "none";
}

/**
 * Access policy for expired / suspended accounts:
 * - Existing data is preserved and readable.
 * - Mutating gated features (create listings, brands, ads, bot, CSV, automations) are denied.
 * - Demo accounts keep Growth fallback unless explicitly suspended.
 */
export function mutationAllowedForLifecycle(lifecycle: SubscriptionLifecycle) {
  return lifecycle === "active" || lifecycle === "expiring_soon" || lifecycle === "trialing";
}

export async function getTenantEntitlements(accountId: string) {
  await ensureSeeded();
  const plan = await resolvePlanSnapshot(accountId);
  const overrides = await sql<OverrideRow>(
    `select feature_key, enabled, limit_value, expires_at, reason, set_by_user_id, updated_at
     from account_feature_overrides where account_id=$1`,
    [accountId],
  );
  const byKey = Object.fromEntries(overrides.map((o) => [o.feature_key, o]));
  const now = Date.now();

  const openRequest = await sqlOne(
    `select id from subscription_requests
     where account_id=$1 and status in ('pending','under_review') limit 1`,
    [accountId],
  );

  let lifecycle = computeLifecycle({
    accountStatus: plan.account?.status,
    subscriptionStatus: plan.status,
    periodEnd: plan.currentPeriodEnd,
    hasOpenRequest: Boolean(openRequest),
  });
  // Demo tenants without a subscriptions row still get Growth features via demo_fallback,
  // but lifecycle would be "none" and block CSV/automations. Treat them as active unless suspended.
  if ("demoFallback" in plan && plan.demoFallback && lifecycle === "none") {
    lifecycle = "active";
  }

  const rows: FeatureEntitlementRow[] = [];
  const effective: Record<string, boolean | number> = {};

  for (const key of TENANT_FEATURE_KEYS) {
    const base = planValue(plan.features, key);
    const ov = byKey[key];
    const active = overrideActive(ov, now);
    const expiredOverride = Boolean(ov?.expires_at && !active && ov);

    let overrideMode: OverrideMode = "inherit";
    let source: EntitlementSource =
      "demoFallback" in plan && plan.demoFallback ? "demo_fallback" : "plan";
    let value: boolean | number = base;

    if (active && ov) {
      if (isLimitKey(key) && ov.limit_value != null) {
        overrideMode = "limit";
        value = ov.limit_value;
        source = ov.expires_at ? "temporary_override" : "override";
      } else if (ov.enabled === true) {
        overrideMode = "enabled";
        value = true;
        source = ov.expires_at ? "temporary_override" : "override";
      } else if (ov.enabled === false) {
        overrideMode = "disabled";
        value = false;
        source = ov.expires_at ? "temporary_override" : "override";
      }
    }

    // Suspended / expired: boolean gates force false for mutations; limits stay visible
    if (
      !mutationAllowedForLifecycle(lifecycle) &&
      !isLimitKey(key) &&
      key !== "microsite" &&
      key !== "inventory" &&
      key !== "lead_crm"
    ) {
      // Keep CRM/inventory/microsite readable; block premium modules
      if (typeof value === "boolean" && value) {
        // still report effective as plan/override for transparency on read-only modules
      }
    }

    effective[key] = isLimitKey(key) ? Number(value) : Boolean(value);
    rows.push({
      feature_key: key,
      plan_default: base,
      override_mode: overrideMode,
      override_enabled: ov?.enabled ?? null,
      override_limit: ov?.limit_value ?? null,
      expires_at: ov?.expires_at ?? null,
      effective: effective[key],
      source,
      expired_override: expiredOverride,
    });
  }

  return {
    accountId,
    planCode: plan.planCode,
    planId: plan.planId,
    subscriptionId: plan.subscriptionId,
    subscriptionStatus: plan.status,
    lifecycle,
    currentPeriodStart: plan.currentPeriodStart,
    currentPeriodEnd: plan.currentPeriodEnd,
    planFeatures: plan.features,
    features: effective,
    rows,
    overrides,
    mutation_allowed: mutationAllowedForLifecycle(lifecycle),
  };
}

export async function canUseFeature(accountId: string, featureKey: string) {
  const ent = await getTenantEntitlements(accountId);
  const value = ent.features[featureKey];
  if (typeof value === "boolean") {
    if (!value) {
      return {
        allowed: false as const,
        reason: `Feature "${featureKey}" is not enabled (plan ${ent.planCode}, lifecycle ${ent.lifecycle}). Request an upgrade or ask Super Admin.`,
        upgrade_required: true as const,
        feature: featureKey,
        planCode: ent.planCode,
        lifecycle: ent.lifecycle,
        source: ent.rows.find((r) => r.feature_key === featureKey)?.source || "plan",
      };
    }
    if (
      !ent.mutation_allowed &&
      !["microsite", "inventory", "lead_crm", "reports"].includes(featureKey)
    ) {
      return {
        allowed: false as const,
        reason: `Account is ${ent.lifecycle}. Existing data is preserved; new use of "${featureKey}" is paused until the subscription is reactivated.`,
        upgrade_required: true as const,
        feature: featureKey,
        planCode: ent.planCode,
        lifecycle: ent.lifecycle,
        source: ent.rows.find((r) => r.feature_key === featureKey)?.source || "plan",
      };
    }
    return {
      allowed: true as const,
      planCode: ent.planCode,
      lifecycle: ent.lifecycle,
      source: ent.rows.find((r) => r.feature_key === featureKey)?.source || "plan",
    };
  }
  return {
    allowed: true as const,
    planCode: ent.planCode,
    lifecycle: ent.lifecycle,
    source: ent.rows.find((r) => r.feature_key === featureKey)?.source || "plan",
  };
}

export async function getFeatureLimit(accountId: string, featureKey: string) {
  const ent = await getTenantEntitlements(accountId);
  const value = ent.features[featureKey];
  const limit = typeof value === "number" ? value : Number(value);
  return {
    limit: Number.isFinite(limit) ? limit : null,
    planCode: ent.planCode,
    lifecycle: ent.lifecycle,
    source: ent.rows.find((r) => r.feature_key === featureKey)?.source || "plan",
  };
}

export async function checkFeatureLimit(
  accountId: string,
  featureKey: string,
  currentUsage: number,
) {
  const { limit, planCode, lifecycle, source } = await getFeatureLimit(accountId, featureKey);
  if (limit == null) {
    return { allowed: true as const, planCode, lifecycle, source };
  }
  if (currentUsage >= limit) {
    return {
      allowed: false as const,
      reason: `Limit reached for ${featureKey} (${currentUsage}/${limit}). Upgrade your plan or ask Super Admin to raise the tenant limit.`,
      upgrade_required: true as const,
      feature: featureKey,
      limit,
      used: currentUsage,
      planCode,
      lifecycle,
      source,
    };
  }
  return {
    allowed: true as const,
    planCode,
    lifecycle,
    source,
    limit,
    used: currentUsage,
  };
}

export async function setTenantFeatureOverride(input: {
  accountId: string;
  featureKey: string;
  /** null / omit + clear = inherit plan default */
  mode?: OverrideMode;
  enabled?: boolean | null;
  limitValue?: number | null;
  expiresAt?: string | null;
  reason?: string | null;
  actorUserId?: string | null;
  reset?: boolean;
}) {
  await ensureSeeded();
  if (!TENANT_FEATURE_KEYS.includes(input.featureKey as TenantFeatureKey) && !input.reset) {
    // Allow any plan feature key still, but prefer known keys
  }

  const previous = await sqlOne<OverrideRow>(
    `select feature_key, enabled, limit_value, expires_at, reason, set_by_user_id, updated_at
     from account_feature_overrides where account_id=$1 and feature_key=$2`,
    [input.accountId, input.featureKey],
  );

  if (input.reset || input.mode === "inherit") {
    await withTransaction(async (tx) => {
      await tx.sql(
        `delete from account_feature_overrides where account_id=$1 and feature_key=$2`,
        [input.accountId, input.featureKey],
      );
      await tx.sql(
        `insert into feature_access_history
           (account_id, feature_key, action, detail, actor_user_id, previous_value, new_value, reason)
         values ($1,$2,'reset_to_default',$3::jsonb,$4,$5::jsonb,$6::jsonb,$7)`,
        [
          input.accountId,
          input.featureKey,
          JSON.stringify({ reset: true }),
          input.actorUserId || null,
          JSON.stringify(previous || {}),
          JSON.stringify({ mode: "inherit" }),
          input.reason || "reset_to_plan_default",
        ],
      );
    });
    await recordSubscriptionAudit({
      accountId: input.accountId,
      actorUserId: input.actorUserId,
      action: "feature_override.reset",
      entityType: "feature_override",
      previousValue: previous || {},
      newValue: { mode: "inherit" },
      reason: input.reason,
    });
    return getTenantEntitlements(input.accountId);
  }

  let enabled: boolean | null = input.enabled ?? null;
  let limitValue: number | null = input.limitValue ?? null;
  if (input.mode === "enabled") {
    enabled = true;
    if (!isLimitKey(input.featureKey)) limitValue = null;
  } else if (input.mode === "disabled") {
    enabled = false;
    if (!isLimitKey(input.featureKey)) limitValue = null;
  } else if (input.mode === "limit") {
    enabled = null;
  }

  const action =
    input.expiresAt
      ? "temporary_grant"
      : enabled === false
        ? "disabled"
        : limitValue != null
          ? "limit_changed"
          : "enabled";

  await withTransaction(async (tx) => {
    await tx.sql(
      `insert into account_feature_overrides
         (account_id, feature_key, enabled, limit_value, reason, set_by_user_id, expires_at, updated_at)
       values ($1,$2,$3,$4,$5,$6,$7::timestamptz,now())
       on conflict (account_id, feature_key) do update set
         enabled=excluded.enabled,
         limit_value=excluded.limit_value,
         reason=excluded.reason,
         set_by_user_id=excluded.set_by_user_id,
         expires_at=excluded.expires_at,
         updated_at=now()`,
      [
        input.accountId,
        input.featureKey,
        enabled,
        limitValue,
        input.reason || null,
        input.actorUserId || null,
        input.expiresAt || null,
      ],
    );
    await tx.sql(
      `insert into feature_access_history
         (account_id, feature_key, action, detail, actor_user_id, previous_value, new_value, reason)
       values ($1,$2,$3,$4::jsonb,$5,$6::jsonb,$7::jsonb,$8)`,
      [
        input.accountId,
        input.featureKey,
        action,
        JSON.stringify({
          enabled,
          limit_value: limitValue,
          expires_at: input.expiresAt || null,
        }),
        input.actorUserId || null,
        JSON.stringify(previous || {}),
        JSON.stringify({
          enabled,
          limit_value: limitValue,
          expires_at: input.expiresAt || null,
        }),
        input.reason || null,
      ],
    );
  });

  await recordSubscriptionAudit({
    accountId: input.accountId,
    actorUserId: input.actorUserId,
    action: `feature_override.${action}`,
    entityType: "feature_override",
    previousValue: previous || {},
    newValue: {
      enabled,
      limit_value: limitValue,
      expires_at: input.expiresAt || null,
    },
    reason: input.reason,
  });

  return getTenantEntitlements(input.accountId);
}
