import { sql, sqlOne } from "@/lib/db";

export type PlanCode = "starter" | "growth" | "business" | "enterprise";

export type PlanFeatureMap = {
  max_listings: number;
  max_agents: number;
  max_microsite_templates: number;
  max_brands: number;
  whatsapp_inbox: boolean;
  whatsapp_campaigns: boolean;
  whatsapp_bot: boolean;
  call_campaigns: boolean;
  agent_calling: boolean;
  automated_voice_campaigns: boolean;
  ivr_builder: boolean;
  call_recordings: boolean;
  call_analytics: boolean;
  automations: boolean;
  portal_integrations: boolean;
  lead_assignment: boolean;
  site_visits: boolean;
  quotations: boolean;
  advanced_crm: boolean;
  advanced_reports: boolean;
  report_export: boolean;
  campaign_analytics: boolean;
  ad_manager: boolean;
  multi_brand: boolean;
  csv_import: boolean;
  microsite: boolean;
  inventory: boolean;
  lead_crm: boolean;
  max_messages_per_month: number;
  max_campaigns_per_month: number;
  ai_bot_tokens_per_month: number;
  priority_support: boolean;
  custom_integrations: boolean;
};

export const DEFAULT_PLAN_FEATURES: Record<PlanCode, PlanFeatureMap> = {
  starter: {
    max_listings: 25,
    max_agents: 1,
    max_microsite_templates: 1,
    max_brands: 1,
    whatsapp_inbox: false,
    whatsapp_campaigns: false,
    whatsapp_bot: false,
    call_campaigns: false,
    agent_calling: false,
    automated_voice_campaigns: false,
    ivr_builder: false,
    call_recordings: false,
    call_analytics: false,
    automations: false,
    portal_integrations: false,
    lead_assignment: false,
    site_visits: false,
    quotations: false,
    advanced_crm: false,
    advanced_reports: false,
    report_export: false,
    campaign_analytics: false,
    ad_manager: false,
    multi_brand: false,
    csv_import: false,
    microsite: true,
    inventory: true,
    lead_crm: true,
    max_messages_per_month: 200,
    max_campaigns_per_month: 0,
    ai_bot_tokens_per_month: 0,
    priority_support: false,
    custom_integrations: false,
  },
  growth: {
    max_listings: 150,
    max_agents: 3,
    max_microsite_templates: 3,
    max_brands: 2,
    whatsapp_inbox: true,
    whatsapp_campaigns: true,
    whatsapp_bot: true,
    call_campaigns: true,
    agent_calling: true,
    automated_voice_campaigns: false,
    ivr_builder: false,
    call_recordings: true,
    call_analytics: true,
    automations: true,
    portal_integrations: false,
    lead_assignment: true,
    site_visits: true,
    quotations: true,
    advanced_crm: true,
    advanced_reports: true,
    report_export: true,
    campaign_analytics: false,
    ad_manager: true,
    multi_brand: true,
    csv_import: true,
    microsite: true,
    inventory: true,
    lead_crm: true,
    max_messages_per_month: 2000,
    max_campaigns_per_month: 10,
    ai_bot_tokens_per_month: 100000,
    priority_support: false,
    custom_integrations: false,
  },
  business: {
    max_listings: 500,
    max_agents: 10,
    max_microsite_templates: 3,
    max_brands: 5,
    whatsapp_inbox: true,
    whatsapp_campaigns: true,
    whatsapp_bot: true,
    call_campaigns: true,
    agent_calling: true,
    automated_voice_campaigns: true,
    ivr_builder: true,
    call_recordings: true,
    call_analytics: true,
    automations: true,
    portal_integrations: true,
    lead_assignment: true,
    site_visits: true,
    quotations: true,
    advanced_crm: true,
    advanced_reports: true,
    report_export: true,
    campaign_analytics: true,
    ad_manager: true,
    multi_brand: true,
    csv_import: true,
    microsite: true,
    inventory: true,
    lead_crm: true,
    max_messages_per_month: 10000,
    max_campaigns_per_month: 50,
    ai_bot_tokens_per_month: 500000,
    priority_support: false,
    custom_integrations: false,
  },
  enterprise: {
    max_listings: 5000,
    max_agents: 50,
    max_microsite_templates: 3,
    max_brands: 25,
    whatsapp_inbox: true,
    whatsapp_campaigns: true,
    whatsapp_bot: true,
    call_campaigns: true,
    agent_calling: true,
    automated_voice_campaigns: true,
    ivr_builder: true,
    call_recordings: true,
    call_analytics: true,
    automations: true,
    portal_integrations: true,
    lead_assignment: true,
    site_visits: true,
    quotations: true,
    advanced_crm: true,
    advanced_reports: true,
    report_export: true,
    campaign_analytics: true,
    ad_manager: true,
    multi_brand: true,
    csv_import: true,
    microsite: true,
    inventory: true,
    lead_crm: true,
    max_messages_per_month: 100000,
    max_campaigns_per_month: 500,
    ai_bot_tokens_per_month: 2000000,
    priority_support: true,
    custom_integrations: true,
  },
};

const PLAN_META: Record<
  PlanCode,
  { name: string; description: string; monthly: number; yearly: number; sort: number }
> = {
  starter: {
    name: "Starter",
    description: "One dealer desk with limited inventory, one microsite, basic CRM and QR codes.",
    monthly: 999,
    yearly: 9990,
    sort: 10,
  },
  growth: {
    name: "Growth",
    description: "Advanced CRM, WhatsApp inbox, campaigns, visits, quotations and reports.",
    monthly: 2999,
    yearly: 29990,
    sort: 20,
  },
  business: {
    name: "Business",
    description: "Higher limits, multiple agents, automations, portal integrations and analytics.",
    monthly: 7999,
    yearly: 79990,
    sort: 30,
  },
  enterprise: {
    name: "Enterprise",
    description: "Custom limits, teams, priority support and custom integrations.",
    monthly: 0,
    yearly: 0,
    sort: 40,
  },
};

function serializeFeature(value: number | boolean | string): { value: string; type: string } {
  if (typeof value === "boolean") return { value: value ? "true" : "false", type: "boolean" };
  if (typeof value === "number") return { value: String(value), type: "number" };
  return { value: String(value), type: "string" };
}

/** Ensure catalog plans exist (admin-editable thereafter; prices not hardcoded in UI). */
export async function ensureSubscriptionPlans() {
  for (const code of Object.keys(PLAN_META) as PlanCode[]) {
    const meta = PLAN_META[code];
    const existing = await sqlOne<{ id: string }>(
      `select id from subscription_plans where code=$1`,
      [code],
    );
    let planId = existing?.id;
    if (!planId) {
      const row = await sqlOne<{ id: string }>(
        `insert into subscription_plans
          (code, name, description, price_inr_monthly, price_inr_yearly, sort_order, is_custom, trial_days)
         values ($1,$2,$3,$4,$5,$6,$7,$8)
         returning id`,
        [
          code,
          meta.name,
          meta.description,
          meta.monthly,
          meta.yearly,
          meta.sort,
          code === "enterprise",
          code === "starter" ? 14 : 7,
        ],
      );
      planId = row?.id;
    }
    if (!planId) continue;

    const features = DEFAULT_PLAN_FEATURES[code];
    for (const [key, raw] of Object.entries(features)) {
      const { value, type } = serializeFeature(raw as number | boolean);
      await sql(
        `insert into plan_features (plan_id, feature_key, feature_value, value_type)
         values ($1,$2,$3,$4)
         on conflict (plan_id, feature_key) do nothing`,
        [planId, key, value, type],
      );
    }
  }
}

export async function listPublicPlans() {
  await ensureSubscriptionPlans();
  return sql<{
    id: string;
    code: string;
    name: string;
    description: string | null;
    price_inr_monthly: number;
    price_inr_yearly: number;
    trial_days: number;
    is_custom: boolean;
    sort_order: number;
  }>(
    `select id, code, name, description, price_inr_monthly, price_inr_yearly,
            trial_days, is_custom, sort_order
     from subscription_plans
     where active and is_public
     order by sort_order, name`,
  );
}

export async function getPlanByCode(code: string) {
  await ensureSubscriptionPlans();
  return sqlOne<{
    id: string;
    code: string;
    name: string;
    description: string | null;
    price_inr_monthly: number;
    price_inr_yearly: number;
    trial_days: number;
    is_custom: boolean;
    active: boolean;
  }>(`select * from subscription_plans where code=$1`, [code]);
}

export async function getPlanFeatures(planId: string): Promise<PlanFeatureMap> {
  const rows = await sql<{ feature_key: string; feature_value: string; value_type: string }>(
    `select feature_key, feature_value, value_type from plan_features where plan_id=$1`,
    [planId],
  );
  const base: PlanFeatureMap = { ...DEFAULT_PLAN_FEATURES.starter };
  for (const row of rows) {
    const key = row.feature_key as keyof PlanFeatureMap;
    if (!(key in base)) continue;
    if (row.value_type === "boolean") {
      (base as Record<string, unknown>)[key] = row.feature_value === "true";
    } else if (row.value_type === "number") {
      (base as Record<string, unknown>)[key] = Number(row.feature_value);
    } else {
      (base as Record<string, unknown>)[key] = row.feature_value;
    }
  }
  return base;
}

export async function upsertPlanFeature(
  planId: string,
  featureKey: string,
  featureValue: string | number | boolean,
) {
  const { value, type } = serializeFeature(featureValue);
  await sql(
    `insert into plan_features (plan_id, feature_key, feature_value, value_type)
     values ($1,$2,$3,$4)
     on conflict (plan_id, feature_key) do update set
       feature_value = excluded.feature_value,
       value_type = excluded.value_type`,
    [planId, featureKey, value, type],
  );
}
