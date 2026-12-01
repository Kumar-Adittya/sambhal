import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import {
  getCredentialStatus,
  savePortalCredentials,
  testPortalConnection,
  clearPortalCredentials,
  CREDENTIAL_FIELD_DEFS,
} from "@/lib/integrations/portals/credentials-manager";
import {
  getPortalCapabilityMatrix,
  listPortalCapabilityMatrices,
} from "@/lib/integrations/portals/capability-registry";
import { generatePortalFeed, listFeedHistory } from "@/lib/integrations/portals/feeds";
import {
  activatePortalIntegration,
  getOperationalHealth,
  sweepDeadLetterJobs,
} from "@/lib/integrations/portals/production-ops";
import { validatePortalEnvironment } from "@/lib/integrations/portals/env-validation";
import { ingestPortalLead } from "@/lib/integrations/portals/lead-ingest";
import { isPortalCode } from "@/lib/integrations/portals/types";
import { getApiDealerContext } from "@/lib/session";
import { disconnectPortal } from "@/lib/integrations/portals/service";

export async function GET(request: Request) {
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account } = _apiCtx;
  const url = new URL(request.url);
  const view = url.searchParams.get("view") || "health";
  const portal = url.searchParams.get("portal");

  if (view === "capabilities") {
    return NextResponse.json({
      matrices: listPortalCapabilityMatrices(),
      env: validatePortalEnvironment(),
    });
  }

  if (view === "capability" && portal && isPortalCode(portal)) {
    return NextResponse.json({ matrix: getPortalCapabilityMatrix(portal) });
  }

  if (view === "credentials" && portal && isPortalCode(portal)) {
    const status = await getCredentialStatus(account.id, portal);
    return NextResponse.json({
      status,
      fields: CREDENTIAL_FIELD_DEFS.map((f) => ({
        key: f.key,
        label: f.label,
        secret: f.secret,
      })),
    });
  }

  if (view === "feeds") {
    const history = await listFeedHistory(account.id);
    return NextResponse.json({ history });
  }

  if (view === "health") {
    const health = await getOperationalHealth(account.id);
    return NextResponse.json(health);
  }

  return NextResponse.json({ error: "unknown_view" }, { status: 400 });
}

export async function POST(request: Request) {
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account, user } = _apiCtx;
  const body = (await request.json()) as Record<string, unknown>;
  const action = String(body.action || "");
  const portalRaw = String(body.portal_code || "");
  const portalCode = isPortalCode(portalRaw) ? portalRaw : null;
  const actorUserId = user?.id ?? null;

  if (action === "save_credentials") {
    if (!portalCode) return NextResponse.json({ error: "portal_code required" }, { status: 400 });
    const credentials = (body.credentials || {}) as Record<string, string>;
    const result = await savePortalCredentials({
      accountId: account.id,
      portalCode,
      credentials,
      tokenExpiresAt: body.token_expires_at ? String(body.token_expires_at) : null,
      webhookUrl: body.webhook_url ? String(body.webhook_url) : null,
      actorUserId,
      rotate: Boolean(body.rotate),
    });
    revalidatePath("/portal/integrations");
    return NextResponse.json(result, { status: result.ok ? 200 : 400 });
  }

  if (action === "test_connection") {
    if (!portalCode) return NextResponse.json({ error: "portal_code required" }, { status: 400 });
    const result = await testPortalConnection({
      accountId: account.id,
      portalCode,
      actorUserId,
    });
    revalidatePath("/portal/integrations");
    return NextResponse.json(result);
  }

  if (action === "clear_credentials" || action === "disconnect") {
    if (!portalCode) return NextResponse.json({ error: "portal_code required" }, { status: 400 });
    if (action === "disconnect") {
      await disconnectPortal({ accountId: account.id, portalCode, actorUserId });
    } else {
      await clearPortalCredentials({ accountId: account.id, portalCode, actorUserId });
    }
    revalidatePath("/portal/integrations");
    return NextResponse.json({ ok: true });
  }

  if (action === "activate") {
    if (!portalCode) return NextResponse.json({ error: "portal_code required" }, { status: 400 });
    const result = await activatePortalIntegration({
      accountId: account.id,
      portalCode,
      actorUserId,
    });
    revalidatePath("/portal/integrations");
    return NextResponse.json(result, { status: result.ok ? 200 : 400 });
  }

  if (action === "generate_feed") {
    if (!portalCode) return NextResponse.json({ error: "portal_code required" }, { status: 400 });
    const format = body.format === "csv" ? "csv" : "xml";
    const result = await generatePortalFeed({
      accountId: account.id,
      accountSlug: account.slug,
      portalCode,
      format,
      listingIds: Array.isArray(body.listing_ids)
        ? (body.listing_ids as string[])
        : undefined,
      actorUserId,
    });
    if (!result.ok) return NextResponse.json(result, { status: 400 });
    // Return downloadable body once — never claim published.
    return NextResponse.json({
      ok: true,
      feed_id: result.feed_id,
      filename: result.filename,
      content_type: result.content_type,
      body: result.body,
      validation: result.validation,
      checksum: result.checksum,
      listing_count: result.listing_count,
      publication_claim: result.publication_claim,
    });
  }

  if (action === "test_enquiry") {
    if (!portalCode) return NextResponse.json({ error: "portal_code required" }, { status: 400 });
    const result = await ingestPortalLead({
      portalCode,
      accountIdHint: account.id,
      channel: portalCode === "justdial" ? "email" : "api",
      demoLabel: true,
      payload: {
        _demo: true,
        enquiryId: `P5-TEST-${Date.now()}`,
        lead_id: `P5-TEST-${Date.now()}`,
        mbLeadId: `P5-TEST-${Date.now()}`,
        jd_lead_id: `P5-TEST-${Date.now()}`,
        nbLeadId: `P5-TEST-${Date.now()}`,
        name: "Phase 5 Test Enquiry",
        lead_name: "Phase 5 Test Enquiry",
        userName: "Phase 5 Test Enquiry",
        cname: "Phase 5 Test Enquiry",
        customerName: "Phase 5 Test Enquiry",
        mobile: "9000555666",
        phone_number: "9000555666",
        userMobile: "9000555666",
        customerPhone: "9000555666",
        message: "[DEMO] Phase 5 onboarding test enquiry",
        enquiry: "[DEMO] Phase 5 onboarding test enquiry",
      },
    });
    revalidatePath("/portal/leads");
    return NextResponse.json({ ok: result.ok, result });
  }

  if (action === "sweep_dead_letter") {
    const result = await sweepDeadLetterJobs(account.id);
    return NextResponse.json(result);
  }

  return NextResponse.json({ error: "invalid_action" }, { status: 400 });
}
