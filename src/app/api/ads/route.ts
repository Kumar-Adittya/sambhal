import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { ensureSeeded } from "@/lib/db";
import { getApiDealerContext } from "@/lib/session";
import { requireFeature } from "@/lib/billing/feature-governance";
import { enforceRateLimit } from "@/lib/security/enforce-rate-limit";
import { clientIp } from "@/lib/security/rate-limit";
import {
  createMetaCampaign,
  disconnectMetaConnection,
  getMetaConnection,
  ingestMetaAdLead,
  listMetaCampaigns,
  testMetaConnection,
  upsertMetaConnection,
} from "@/lib/ads/meta";
import { getMetaIntegrationSnapshot } from "@/lib/ads/health";
import { writeMetaAudit } from "@/lib/ads/audit";
import { metaOAuthConfigured } from "@/lib/ads/graph";

export async function GET() {
  await ensureSeeded();
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account } = _apiCtx;
  const [connection, campaigns, snapshot] = await Promise.all([
    getMetaConnection(account.id),
    listMetaCampaigns(account.id),
    getMetaIntegrationSnapshot(account.id),
  ]);
  return NextResponse.json({
    connection,
    campaigns,
    health: snapshot.health,
    assets: snapshot.assets,
    recentAudit: snapshot.recentAudit,
    oauthConfigured: metaOAuthConfigured(),
    note: "Spend figures are only shown when synced from authorized Meta APIs — never fabricated. Access tokens are never returned.",
  });
}

export async function POST(request: Request) {
  await ensureSeeded();
  const limited = enforceRateLimit(request, "dealer_api", `ads:${clientIp(request)}`);
  if (limited) return limited;

  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account, user } = _apiCtx;
  const gate = await requireFeature(account.id, "ad_manager");
  // Phase 9: enforce entitlements for all tenants including demo (overrides + suspension).
  if (!gate.allowed) {
    return NextResponse.json(gate, { status: 402 });
  }

  const body = (await request.json()) as Record<string, unknown>;
  const action = String(body.action || "connect");

  if (action === "connect") {
    // Demo-only connection metadata. Live tokens must go through OAuth — never accept
    // browser-pasted live access tokens here.
    const mode = body.mode === "live" ? "live" : "demo";
    if (mode === "live" || body.access_token) {
      return NextResponse.json(
        {
          error: "use_oauth",
          message:
            "Live Meta connections require OAuth via Connect Meta. Demo mode can map a Page ID for local lead routing only.",
        },
        { status: 400 },
      );
    }

    const connection = await upsertMetaConnection(account.id, {
      brand_id: body.brand_id ? String(body.brand_id) : null,
      mode: "demo",
      meta_business_id: body.meta_business_id ? String(body.meta_business_id) : null,
      meta_ad_account_id: body.meta_ad_account_id ? String(body.meta_ad_account_id) : null,
      facebook_page_id: body.facebook_page_id ? String(body.facebook_page_id) : null,
      facebook_page_name: body.facebook_page_name ? String(body.facebook_page_name) : null,
      instagram_account_id: body.instagram_account_id
        ? String(body.instagram_account_id)
        : null,
      instagram_account_name: body.instagram_account_name
        ? String(body.instagram_account_name)
        : null,
      connection_status: body.facebook_page_id ? "connected" : "pending",
    });
    await writeMetaAudit({
      accountId: account.id,
      actorUserId: user.id,
      action: "demo_connection_saved",
      detail: {
        facebook_page_id: body.facebook_page_id || null,
        note: "Demo mapping only — not Meta OAuth.",
      },
    });
    revalidatePath("/portal/ads");
    return NextResponse.json({ ok: true, connection, demo: true });
  }

  if (action === "disconnect") {
    const result = await disconnectMetaConnection(account.id, user.id);
    revalidatePath("/portal/ads");
    return NextResponse.json(result, { status: result.ok ? 200 : 400 });
  }

  if (action === "test") {
    const result = await testMetaConnection(account.id);
    return NextResponse.json(result);
  }

  if (action === "create_campaign") {
    if (!body.name) return NextResponse.json({ error: "name required" }, { status: 400 });
    const campaign = await createMetaCampaign(account.id, {
      name: String(body.name),
      objective: body.objective ? String(body.objective) : undefined,
      daily_budget: body.daily_budget != null ? Number(body.daily_budget) : null,
      listing_id: body.listing_id ? String(body.listing_id) : null,
      project_id: body.project_id ? String(body.project_id) : null,
      brand_id: body.brand_id ? String(body.brand_id) : null,
    });
    revalidatePath("/portal/ads");
    return NextResponse.json({ ok: true, campaign }, { status: 201 });
  }

  if (action === "ingest_lead") {
    // Server/demo webhook path — accountId from session, never payload
    const result = await ingestMetaAdLead({
      accountId: account.id,
      payload: (body.payload as Record<string, unknown>) || body,
      campaignId: body.campaign_id ? String(body.campaign_id) : null,
    });
    revalidatePath("/portal/leads");
    return NextResponse.json(result, { status: result.ok ? 201 : 400 });
  }

  return NextResponse.json({ error: "unknown_action" }, { status: 400 });
}
