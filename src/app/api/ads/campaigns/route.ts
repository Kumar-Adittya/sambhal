import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { ensureSeeded } from "@/lib/db";
import { getApiDealerContext } from "@/lib/session";
import { requireFeature } from "@/lib/billing/feature-governance";
import { enforceRateLimit } from "@/lib/security/enforce-rate-limit";
import { clientIp } from "@/lib/security/rate-limit";
import {
  createAd,
  createAdSet,
  createCampaignDraft,
  listAds,
  listAdSets,
  listCampaignsDetailed,
  markCampaignReady,
  updateCampaignDraft,
} from "@/lib/ads/campaigns";
import {
  buildPublishReview,
  publishCampaign,
  setCampaignDelivery,
  syncCampaignStatus,
} from "@/lib/ads/publish";
import { PROPERTY_CAMPAIGN_TEMPLATES } from "@/lib/ads/templates";
import { evaluateInstagramAdvertisingEligibility } from "@/lib/ads/instagram";
import { ODAX_OBJECTIVES, optimizationGoalsFor } from "@/lib/ads/objectives";

export const runtime = "nodejs";

export async function GET(request: Request) {
  await ensureSeeded();
  const ctx = await getApiDealerContext();
  if (!ctx.ok) return ctx.response;
  const url = new URL(request.url);
  const campaignId = url.searchParams.get("campaign_id");
  const [campaigns, adsets, ads, ig] = await Promise.all([
    listCampaignsDetailed(ctx.account.id),
    listAdSets(ctx.account.id, campaignId || undefined),
    listAds(ctx.account.id, campaignId || undefined),
    evaluateInstagramAdvertisingEligibility(ctx.account.id),
  ]);
  return NextResponse.json({
    campaigns,
    adsets,
    ads,
    templates: PROPERTY_CAMPAIGN_TEMPLATES,
    objectives: ODAX_OBJECTIVES,
    optimization_goals: Object.fromEntries(
      ODAX_OBJECTIVES.map((o) => [o, optimizationGoalsFor(o)]),
    ),
    instagram: ig,
    note: "Local draft ≠ Meta published. Demo campaigns never spend.",
  });
}

export async function POST(request: Request) {
  await ensureSeeded();
  const limited = enforceRateLimit(
    request,
    "dealer_api",
    `ads-campaigns:${clientIp(request)}`,
  );
  if (limited) return limited;

  const ctx = await getApiDealerContext();
  if (!ctx.ok) return ctx.response;
  const { account, user } = ctx;

  const gate = await requireFeature(account.id, "ad_manager");
  if (!gate.allowed) return NextResponse.json(gate, { status: 402 });

  const body = (await request.json()) as Record<string, unknown>;
  const action = String(body.action || "create");

  if (action === "create") {
    const result = await createCampaignDraft(account.id, {
      name: String(body.name || "Untitled campaign"),
      objective: body.objective ? String(body.objective) : undefined,
      daily_budget: body.daily_budget != null ? Number(body.daily_budget) : null,
      lifetime_budget: body.lifetime_budget != null ? Number(body.lifetime_budget) : null,
      currency: body.currency ? String(body.currency) : "INR",
      budget_level: body.budget_level === "campaign" ? "campaign" : "adset",
      listing_id: body.listing_id ? String(body.listing_id) : null,
      project_id: body.project_id ? String(body.project_id) : null,
      brand_id: body.brand_id ? String(body.brand_id) : null,
      facebook_page_id: body.facebook_page_id ? String(body.facebook_page_id) : null,
      instagram_actor_id: body.instagram_actor_id
        ? String(body.instagram_actor_id)
        : null,
      meta_ad_account_id: body.meta_ad_account_id
        ? String(body.meta_ad_account_id)
        : null,
      special_ad_categories: Array.isArray(body.special_ad_categories)
        ? body.special_ad_categories.map(String)
        : undefined,
      special_ad_category_country: Array.isArray(body.special_ad_category_country)
        ? body.special_ad_category_country.map(String)
        : undefined,
      template_key: body.template_key ? String(body.template_key) : null,
      demo: body.demo != null ? Boolean(body.demo) : undefined,
      actorUserId: user.id,
    });
    revalidatePath("/portal/ads");
    return NextResponse.json(result, { status: result.ok ? 201 : 400 });
  }

  if (action === "update") {
    if (!body.campaign_id) {
      return NextResponse.json({ error: "campaign_id_required" }, { status: 400 });
    }
    const result = await updateCampaignDraft(account.id, String(body.campaign_id), {
      ...body,
      name: body.name ? String(body.name) : undefined,
      actorUserId: user.id,
      confirm_budget_increase: Boolean(body.confirm_budget_increase),
    } as never);
    revalidatePath("/portal/ads");
    return NextResponse.json(result, { status: result.ok ? 200 : 400 });
  }

  if (action === "create_adset") {
    if (!body.campaign_id || !body.name) {
      return NextResponse.json({ error: "campaign_id_and_name_required" }, { status: 400 });
    }
    const result = await createAdSet(account.id, {
      campaign_id: String(body.campaign_id),
      name: String(body.name),
      optimization_goal: body.optimization_goal
        ? String(body.optimization_goal)
        : undefined,
      billing_event: body.billing_event ? String(body.billing_event) : undefined,
      daily_budget: body.daily_budget != null ? Number(body.daily_budget) : null,
      lifetime_budget: body.lifetime_budget != null ? Number(body.lifetime_budget) : null,
      targeting: (body.targeting as never) || undefined,
      placements: (body.placements as Record<string, unknown>) || undefined,
      destination_type: body.destination_type ? String(body.destination_type) : undefined,
      lead_form_id: body.lead_form_id ? String(body.lead_form_id) : null,
      start_time: body.start_time ? String(body.start_time) : null,
      end_time: body.end_time ? String(body.end_time) : null,
      actorUserId: user.id,
    });
    revalidatePath("/portal/ads");
    return NextResponse.json(result, { status: result.ok ? 201 : 400 });
  }

  if (action === "create_ad") {
    const publishGate = await requireFeature(account.id, "meta_creative_manager");
    if (!publishGate.allowed) return NextResponse.json(publishGate, { status: 402 });
    if (!body.campaign_id || !body.adset_id || !body.creative_id || !body.name) {
      return NextResponse.json({ error: "missing_fields" }, { status: 400 });
    }
    const result = await createAd(account.id, {
      campaign_id: String(body.campaign_id),
      adset_id: String(body.adset_id),
      creative_id: String(body.creative_id),
      name: String(body.name),
      actorUserId: user.id,
    });
    revalidatePath("/portal/ads");
    return NextResponse.json(result, { status: result.ok ? 201 : 400 });
  }

  if (action === "mark_ready") {
    if (!body.campaign_id) {
      return NextResponse.json({ error: "campaign_id_required" }, { status: 400 });
    }
    const result = await markCampaignReady(account.id, String(body.campaign_id));
    return NextResponse.json(result, { status: result.ok ? 200 : 400 });
  }

  if (action === "review") {
    if (!body.campaign_id) {
      return NextResponse.json({ error: "campaign_id_required" }, { status: 400 });
    }
    const result = await buildPublishReview(account.id, String(body.campaign_id));
    return NextResponse.json(result, { status: result.ok ? 200 : 400 });
  }

  if (action === "publish") {
    const publishGate = await requireFeature(account.id, "meta_ads_publish");
    if (!publishGate.allowed) return NextResponse.json(publishGate, { status: 402 });
    if (body.instagram_actor_id || body.require_instagram) {
      const igGate = await requireFeature(account.id, "meta_instagram_ads");
      if (!igGate.allowed) return NextResponse.json(igGate, { status: 402 });
    }
    if (!body.campaign_id || !body.idempotency_key) {
      return NextResponse.json(
        { error: "campaign_id_and_idempotency_key_required" },
        { status: 400 },
      );
    }
    const result = await publishCampaign({
      accountId: account.id,
      campaignId: String(body.campaign_id),
      actorUserId: user.id,
      confirm_publish: Boolean(body.confirm_publish),
      idempotency_key: String(body.idempotency_key),
    });
    revalidatePath("/portal/ads");
    return NextResponse.json(result, { status: result.ok ? 200 : 400 });
  }

  if (action === "pause" || action === "resume" || action === "archive") {
    const publishGate = await requireFeature(account.id, "meta_ads_publish");
    if (!publishGate.allowed) return NextResponse.json(publishGate, { status: 402 });
    if (!body.campaign_id) {
      return NextResponse.json({ error: "campaign_id_required" }, { status: 400 });
    }
    const result = await setCampaignDelivery(
      account.id,
      String(body.campaign_id),
      action,
      user.id,
    );
    revalidatePath("/portal/ads");
    return NextResponse.json(result, { status: result.ok ? 200 : 400 });
  }

  if (action === "sync_status") {
    if (!body.campaign_id) {
      return NextResponse.json({ error: "campaign_id_required" }, { status: 400 });
    }
    const result = await syncCampaignStatus(account.id, String(body.campaign_id));
    return NextResponse.json(result, { status: result.ok ? 200 : 400 });
  }

  return NextResponse.json({ error: "unknown_action" }, { status: 400 });
}
