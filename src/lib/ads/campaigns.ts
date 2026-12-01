import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { getDefaultBrand } from "@/lib/brands";
import { getMetaConnection, upsertMetaConnection } from "@/lib/ads/meta";
import { writeMetaAudit } from "@/lib/ads/audit";
import {
  defaultSpecialAdCategories,
  normalizeObjective,
  optimizationGoalsFor,
  type OdaxObjective,
} from "@/lib/ads/objectives";
import { validateBudget } from "@/lib/ads/budget";
import {
  defaultIndiaHousingTargeting,
  validateHousingTargeting,
  type TargetingSpec,
} from "@/lib/ads/targeting";
import { getCampaignTemplate, templateDefaults } from "@/lib/ads/templates";
import { listStoredAssets } from "@/lib/ads/discover";

export type CampaignCreateInput = {
  name: string;
  objective?: string;
  daily_budget?: number | null;
  lifetime_budget?: number | null;
  currency?: string | null;
  budget_level?: "campaign" | "adset";
  listing_id?: string | null;
  project_id?: string | null;
  brand_id?: string | null;
  facebook_page_id?: string | null;
  instagram_actor_id?: string | null;
  meta_ad_account_id?: string | null;
  special_ad_categories?: string[] | null;
  special_ad_category_country?: string[] | null;
  template_key?: string | null;
  /** When true (default if connection is demo / no live token), never publish to Meta. */
  demo?: boolean | null;
  actorUserId?: string | null;
};

async function assertOwnedAssets(
  accountId: string,
  input: {
    pageId?: string | null;
    igId?: string | null;
    adAccountId?: string | null;
  },
) {
  const assets = await listStoredAssets(accountId);
  if (input.pageId) {
    const ok = assets.some(
      (a) => a.asset_type === "page" && a.external_id === input.pageId,
    );
    // Demo may use connection.facebook_page_id without asset row
    const conn = await getMetaConnection(accountId);
    if (!ok && conn?.facebook_page_id !== input.pageId) {
      return { ok: false as const, error: "page_not_owned_by_tenant" };
    }
  }
  if (input.igId) {
    const ok = assets.some(
      (a) => a.asset_type === "instagram" && a.external_id === input.igId,
    );
    const conn = await getMetaConnection(accountId);
    if (!ok && conn?.instagram_account_id !== input.igId) {
      return { ok: false as const, error: "instagram_not_owned_by_tenant" };
    }
  }
  if (input.adAccountId) {
    const ok = assets.some(
      (a) => a.asset_type === "ad_account" && a.external_id === input.adAccountId,
    );
    const conn = await getMetaConnection(accountId);
    if (!ok && conn?.meta_ad_account_id !== input.adAccountId) {
      return { ok: false as const, error: "ad_account_not_owned_by_tenant" };
    }
  }
  return { ok: true as const };
}

export function isDemoCampaignRow(row: { demo?: boolean; publish_mode?: string; status?: string }) {
  return row.demo === true || row.publish_mode === "demo" || row.status === "demo";
}

export async function createCampaignDraft(accountId: string, input: CampaignCreateInput) {
  await ensureSeeded();
  let conn = await getMetaConnection(accountId);
  if (!conn) {
    await upsertMetaConnection(accountId, { mode: "demo" });
    conn = await getMetaConnection(accountId);
  }
  if (!conn) return { ok: false as const, error: "connection_required" };

  const template = input.template_key ? getCampaignTemplate(input.template_key) : null;
  const objective = normalizeObjective(input.objective || template?.objective || "OUTCOME_LEADS");
  const demo =
    input.demo != null
      ? Boolean(input.demo)
      : conn.mode !== "live" || !conn.has_credentials;

  const pageId = input.facebook_page_id || conn.facebook_page_id;
  const igId = input.instagram_actor_id || conn.instagram_account_id;
  const adAccountId = input.meta_ad_account_id || conn.meta_ad_account_id;

  if (!demo) {
    const owned = await assertOwnedAssets(accountId, {
      pageId,
      igId,
      adAccountId,
    });
    if (!owned.ok) return owned;
  }

  if (igId && !pageId) {
    return {
      ok: false as const,
      error: "instagram_requires_page",
      message:
        "Instagram advertising identity requires an associated Facebook Page. Organic IG connection alone is not enough.",
    };
  }

  const cats =
    input.special_ad_categories ||
    (template ? ["HOUSING"] : defaultSpecialAdCategories(true));
  const countries = input.special_ad_category_country || ["IN"];

  const budget = validateBudget({
    dailyBudget: input.daily_budget,
    lifetimeBudget: input.lifetime_budget,
    currency: input.currency || "INR",
  });
  // Drafts may omit budget; only warn
  const brand = input.brand_id || (await getDefaultBrand(accountId))?.id;

  const row = await sqlOne(
    `insert into meta_ad_campaigns (
       account_id, connection_id, brand_id, listing_id, project_id,
       name, status, lifecycle_status, objective, daily_budget, lifetime_budget, currency,
       demo, publish_mode, meta_ad_account_id, facebook_page_id, instagram_actor_id,
       special_ad_categories, special_ad_category_country, budget_level, template_key
     ) values (
       $1::uuid,$2::uuid,nullif($3,'')::uuid,nullif($4,'')::uuid,nullif($5,'')::uuid,
       $6,$7,$7,$8,$9,$10,$11,
       $12,$13,nullif($14,''),nullif($15,''),nullif($16,''),
       $17::jsonb,$18::jsonb,$19,nullif($20,'')
     ) returning *`,
    [
      accountId,
      conn.id,
      brand || "",
      input.listing_id || "",
      input.project_id || "",
      input.name.trim() || template?.name || "Untitled campaign",
      demo ? "demo" : "draft",
      objective,
      input.daily_budget ?? null,
      input.lifetime_budget ?? null,
      budget.currency,
      demo,
      demo ? "demo" : "live",
      adAccountId || "",
      pageId || "",
      igId || "",
      JSON.stringify(cats),
      JSON.stringify(countries),
      input.budget_level || "adset",
      input.template_key || "",
    ],
  );

  await writeMetaAudit({
    accountId,
    actorUserId: input.actorUserId,
    action: "campaign_draft_created",
    entityType: "meta_ad_campaign",
    entityId: (row as { id?: string } | null)?.id || null,
    detail: { demo, objective, template_key: input.template_key || null },
  });

  return {
    ok: true as const,
    campaign: row,
    budgetWarnings: budget.errors.length ? budget.errors : budget.warnings,
    template: template
      ? { key: template.key, note: template.note, suggested: template }
      : null,
  };
}

export async function updateCampaignDraft(
  accountId: string,
  campaignId: string,
  input: Partial<CampaignCreateInput> & {
    status?: string;
    confirm_budget_increase?: boolean;
  },
) {
  await ensureSeeded();
  const existing = await sqlOne<{
    id: string;
    demo: boolean;
    publish_mode: string;
    status: string;
    daily_budget: number | null;
    lifetime_budget: number | null;
    external_campaign_id: string | null;
  }>(
    `select id, demo, publish_mode, status, daily_budget, lifetime_budget, external_campaign_id
     from meta_ad_campaigns where account_id=$1 and id=$2::uuid`,
    [accountId, campaignId],
  );
  if (!existing) return { ok: false as const, error: "not_found" };

  if (
    existing.external_campaign_id &&
    (input.daily_budget != null || input.lifetime_budget != null)
  ) {
    const { budgetIncreaseRequiresConfirm } = await import("@/lib/ads/budget");
    if (
      budgetIncreaseRequiresConfirm(
        {
          dailyBudget: existing.daily_budget,
          lifetimeBudget: existing.lifetime_budget,
        },
        {
          dailyBudget: input.daily_budget,
          lifetimeBudget: input.lifetime_budget,
        },
      ) &&
      !input.confirm_budget_increase
    ) {
      return {
        ok: false as const,
        error: "confirm_budget_increase_required",
        message:
          "Increasing a live campaign budget requires confirm_budget_increase=true. Meta bills the Ad Account directly.",
      };
    }
  }

  const objective = input.objective ? normalizeObjective(input.objective) : null;
  await sql(
    `update meta_ad_campaigns set
       name=coalesce(nullif($3,''), name),
       objective=coalesce(nullif($4,''), objective),
       daily_budget=coalesce($5, daily_budget),
       lifetime_budget=coalesce($6, lifetime_budget),
       currency=coalesce(nullif($7,''), currency),
       facebook_page_id=coalesce(nullif($8,''), facebook_page_id),
       instagram_actor_id=coalesce(nullif($9,''), instagram_actor_id),
       meta_ad_account_id=coalesce(nullif($10,''), meta_ad_account_id),
       special_ad_categories=coalesce($11::jsonb, special_ad_categories),
       special_ad_category_country=coalesce($12::jsonb, special_ad_category_country),
       budget_level=coalesce(nullif($13,''), budget_level),
       status=coalesce(nullif($14,''), status),
       lifecycle_status=coalesce(nullif($14,''), lifecycle_status),
       updated_at=now()
     where account_id=$1 and id=$2::uuid`,
    [
      accountId,
      campaignId,
      input.name || "",
      objective || "",
      input.daily_budget ?? null,
      input.lifetime_budget ?? null,
      input.currency || "",
      input.facebook_page_id || "",
      input.instagram_actor_id || "",
      input.meta_ad_account_id || "",
      input.special_ad_categories ? JSON.stringify(input.special_ad_categories) : null,
      input.special_ad_category_country
        ? JSON.stringify(input.special_ad_category_country)
        : null,
      input.budget_level || "",
      input.status || "",
    ],
  );

  await writeMetaAudit({
    accountId,
    actorUserId: input.actorUserId,
    action: "campaign_updated",
    entityType: "meta_ad_campaign",
    entityId: campaignId,
  });

  return { ok: true as const, campaign: await getCampaign(accountId, campaignId) };
}

export async function getCampaign(accountId: string, campaignId: string) {
  await ensureSeeded();
  return sqlOne(`select * from meta_ad_campaigns where account_id=$1 and id=$2::uuid`, [
    accountId,
    campaignId,
  ]);
}

export async function listCampaignsDetailed(accountId: string) {
  await ensureSeeded();
  return sql(
    `select id, name, status, lifecycle_status, objective, daily_budget, lifetime_budget,
            currency, spend_to_date, leads_count, performance, demo, publish_mode,
            external_campaign_id, meta_ad_account_id, facebook_page_id, instagram_actor_id,
            special_ad_categories, template_key, last_error, last_synced_at,
            published_at, created_at, updated_at
     from meta_ad_campaigns where account_id=$1
     order by created_at desc`,
    [accountId],
  );
}

export async function createAdSet(
  accountId: string,
  input: {
    campaign_id: string;
    name: string;
    optimization_goal?: string;
    billing_event?: string;
    daily_budget?: number | null;
    lifetime_budget?: number | null;
    targeting?: TargetingSpec;
    placements?: Record<string, unknown>;
    destination_type?: string;
    lead_form_id?: string | null;
    start_time?: string | null;
    end_time?: string | null;
    actorUserId?: string | null;
  },
) {
  await ensureSeeded();
  const campaign = await getCampaign(accountId, input.campaign_id);
  if (!campaign) return { ok: false as const, error: "campaign_not_found" };

  const objective = normalizeObjective(
    (campaign as { objective?: string }).objective as string,
  ) as OdaxObjective;
  const allowedGoals = optimizationGoalsFor(objective);
  const goal = input.optimization_goal || allowedGoals[0] || "LEAD_GENERATION";
  if (!allowedGoals.includes(goal)) {
    return {
      ok: false as const,
      error: "optimization_goal_unsupported",
      message: `Optimization goal ${goal} is not supported for objective ${objective}. Allowed: ${allowedGoals.join(", ")}`,
    };
  }

  const cats = (campaign as { special_ad_categories?: unknown }).special_ad_categories;
  const isHousing =
    Array.isArray(cats) && cats.map(String).includes("HOUSING")
      ? true
      : String(cats || "").includes("HOUSING");

  const targeting = input.targeting || defaultIndiaHousingTargeting();
  if (isHousing) {
    const tv = validateHousingTargeting(targeting);
    if (!tv.ok) {
      return {
        ok: false as const,
        error: "targeting_rejected",
        targeting_errors: tv.errors,
      };
    }
  }

  const demo = Boolean((campaign as { demo?: boolean }).demo);
  const pageId = (campaign as { facebook_page_id?: string }).facebook_page_id;
  const igId = (campaign as { instagram_actor_id?: string }).instagram_actor_id;

  const promoted: Record<string, unknown> = {};
  if (pageId) promoted.page_id = pageId;
  if (input.lead_form_id) promoted.lead_gen_form_id = input.lead_form_id;

  const row = await sqlOne(
    `insert into meta_ad_sets (
       account_id, campaign_id, name, status, optimization_goal, billing_event,
       destination_type, daily_budget, lifetime_budget, currency, targeting, placements,
       promoted_object, start_time, end_time, facebook_page_id, instagram_actor_id, demo
     ) values (
       $1::uuid,$2::uuid,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb,$12::jsonb,$13::jsonb,
       nullif($14,'')::timestamptz,nullif($15,'')::timestamptz,nullif($16,''),nullif($17,''),$18
     ) returning *`,
    [
      accountId,
      input.campaign_id,
      input.name.trim(),
      demo ? "demo" : "draft",
      goal,
      input.billing_event || "IMPRESSIONS",
      input.destination_type || (objective === "OUTCOME_LEADS" ? "ON_AD" : "WEBSITE"),
      input.daily_budget ?? (campaign as { daily_budget?: number }).daily_budget ?? null,
      input.lifetime_budget ?? null,
      (campaign as { currency?: string }).currency || "INR",
      JSON.stringify(targeting),
      JSON.stringify(input.placements || {
        publisher_platforms: targeting.publisher_platforms || ["facebook", "instagram"],
        facebook_positions: targeting.facebook_positions || ["feed"],
        instagram_positions: targeting.instagram_positions || ["stream", "story"],
      }),
      JSON.stringify(promoted),
      input.start_time || "",
      input.end_time || "",
      pageId || "",
      igId || "",
      demo,
    ],
  );

  await writeMetaAudit({
    accountId,
    actorUserId: input.actorUserId,
    action: "adset_created",
    entityType: "meta_ad_set",
    entityId: (row as { id?: string } | null)?.id || null,
    detail: { campaign_id: input.campaign_id, demo },
  });

  return { ok: true as const, adset: row };
}

export async function listAdSets(accountId: string, campaignId?: string) {
  await ensureSeeded();
  if (campaignId) {
    return sql(
      `select * from meta_ad_sets where account_id=$1 and campaign_id=$2::uuid order by created_at desc`,
      [accountId, campaignId],
    );
  }
  return sql(
    `select * from meta_ad_sets where account_id=$1 order by created_at desc`,
    [accountId],
  );
}

export async function createAd(
  accountId: string,
  input: {
    campaign_id: string;
    adset_id: string;
    creative_id: string;
    name: string;
    actorUserId?: string | null;
  },
) {
  await ensureSeeded();
  const campaign = await getCampaign(accountId, input.campaign_id);
  const adset = await sqlOne(
    `select * from meta_ad_sets where account_id=$1 and id=$2::uuid and campaign_id=$3::uuid`,
    [accountId, input.adset_id, input.campaign_id],
  );
  const creative = await sqlOne(
    `select id, demo from meta_ad_creatives where account_id=$1 and id=$2::uuid`,
    [accountId, input.creative_id],
  );
  if (!campaign || !adset || !creative) {
    return { ok: false as const, error: "missing_campaign_adset_or_creative" };
  }

  const demo = Boolean((campaign as { demo?: boolean }).demo);
  const row = await sqlOne(
    `insert into meta_ads (
       account_id, campaign_id, adset_id, creative_id, name, status, demo
     ) values ($1::uuid,$2::uuid,$3::uuid,$4::uuid,$5,$6,$7)
     returning *`,
    [
      accountId,
      input.campaign_id,
      input.adset_id,
      input.creative_id,
      input.name.trim(),
      demo ? "demo" : "draft",
      demo,
    ],
  );

  await writeMetaAudit({
    accountId,
    actorUserId: input.actorUserId,
    action: "ad_created",
    entityType: "meta_ad",
    entityId: (row as { id?: string } | null)?.id || null,
  });

  return { ok: true as const, ad: row };
}

export async function listAds(accountId: string, campaignId?: string) {
  await ensureSeeded();
  if (campaignId) {
    return sql(
      `select * from meta_ads where account_id=$1 and campaign_id=$2::uuid order by created_at desc`,
      [accountId, campaignId],
    );
  }
  return sql(`select * from meta_ads where account_id=$1 order by created_at desc`, [
    accountId,
  ]);
}

export async function markCampaignReady(accountId: string, campaignId: string) {
  const campaign = await getCampaign(accountId, campaignId);
  if (!campaign) return { ok: false as const, error: "not_found" };
  if ((campaign as { demo?: boolean }).demo) {
    return { ok: false as const, error: "demo_cannot_be_ready_for_live_publish" };
  }
  const adsets = await listAdSets(accountId, campaignId);
  const ads = await listAds(accountId, campaignId);
  if (!adsets.length) return { ok: false as const, error: "adset_required" };
  if (!ads.length) return { ok: false as const, error: "ad_required" };

  // Validate housing targeting on each ad set
  for (const set of adsets) {
    const targeting = (set as { targeting?: TargetingSpec }).targeting || {};
    const tv = validateHousingTargeting(targeting as TargetingSpec);
    if (!tv.ok) {
      return { ok: false as const, error: "targeting_rejected", targeting_errors: tv.errors };
    }
  }

  await sql(
    `update meta_ad_campaigns set status='ready', lifecycle_status='ready', updated_at=now()
     where account_id=$1 and id=$2::uuid`,
    [accountId, campaignId],
  );
  return { ok: true as const };
}

export { templateDefaults, getCampaignTemplate };
