import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { fireAutomationTrigger } from "@/lib/automations/engine";
import { isWelcomeEligibleSource } from "@/lib/automations/welcome";
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { getAccountBySlug, getApiDealerContext } from "@/lib/session";
import { getLeads } from "@/lib/queries";
import { getDefaultBrand } from "@/lib/brands";
import { normalizeLeadSource, normalizeLeadStatus } from "@/lib/crm/lead-statuses";
import { recordConsent } from "@/lib/privacy/consent";
import { enforceRateLimit } from "@/lib/security/enforce-rate-limit";
import { getSessionUser } from "@/lib/auth";
import { logInfo } from "@/lib/observability/logger";
import { assignLeadOwner } from "@/lib/integrations/portals/lead-assignment";
import { parseVisitTime, scheduleLeadVisit } from "@/lib/visit-scheduling";

export async function GET(request: Request) {
  await ensureSeeded();
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account } = _apiCtx;
  const limited = enforceRateLimit(request, "dealer_api", account.id);
  if (limited) return limited;
  const url = new URL(request.url);
  const limit = url.searchParams.get("limit")
    ? Number(url.searchParams.get("limit"))
    : undefined;
  const offset = url.searchParams.get("offset")
    ? Number(url.searchParams.get("offset"))
    : undefined;
  const leads = await getLeads(account.id, {
    status: url.searchParams.get("status") || undefined,
    q: url.searchParams.get("q") || undefined,
    source: url.searchParams.get("source") || undefined,
    brandId: url.searchParams.get("brand_id") || undefined,
    limit,
    offset,
  });
  return NextResponse.json({ leads });
}

export async function POST(request: Request) {
  await ensureSeeded();
  const body = (await request.json()) as Record<string, unknown>;
  const session = await getSessionUser();

  let accountId: string | undefined;
  let authMode: "session" | "public_slug" = "public_slug";

  if (session) {
    // Authenticated: only trust session tenant (or super_admin explicit slug).
    try {
      const ctx = await getApiDealerContext();
      if (!ctx.ok) return ctx.response;
      accountId = ctx.account.id;
      authMode = "session";
    } catch {
      accountId = undefined;
    }
  } else if (body.slug) {
    const acct = await getAccountBySlug(String(body.slug));
    accountId = acct?.id;
  }
  // Unauthenticated clients must not supply raw account_id (cross-tenant write risk).

  if (!accountId) {
    return NextResponse.json({ error: "account not found" }, { status: 404 });
  }

  const limited = enforceRateLimit(
    request,
    authMode === "session" ? "dealer_api" : "public_enquiry",
    accountId,
  );
  if (limited) return limited;
  logInfo("leads.create", { account_id: accountId, auth_mode: authMode });

  const name = String(body.name || "").trim();
  const mobile = String(body.mobile || "").replace(/\D/g, "");
  if (!name || mobile.length < 10) {
    return NextResponse.json({ error: "name and mobile required" }, { status: 400 });
  }
  if (!body.consent) {
    return NextResponse.json({ error: "consent required" }, { status: 400 });
  }

  const flags = (body.flags || {}) as {
    siteVisit?: boolean;
    callback?: boolean;
    quotation?: boolean;
  };
  const source = normalizeLeadSource(String(body.source || "website"));
  const isSiteVisit = Boolean(body.site_visit) || Boolean(flags.siteVisit) || source === "site_visit";
  const isCallback = Boolean(body.callback) || Boolean(flags.callback) || source === "callback";
  const isQuotation = Boolean(body.quotation) || Boolean(flags.quotation) || source === "quotation";

  const listing = body.listing_id
    ? await sqlOne<{
        id: string;
        brand_id: string | null;
        project_id: string | null;
      }>(`select id, brand_id, project_id from listings where id=$1 and account_id=$2`, [
        body.listing_id,
        accountId,
      ])
    : null;

  let status = normalizeLeadStatus(String(body.status || "new"));
  if (isSiteVisit) status = "site_visit_scheduled";
  else if (isQuotation) status = "follow_up_required";
  else if (isCallback) status = "contacted";

  // Site visits: validate the slot up front and give the booking an owner so the
  // visit is tied to an agent (same assignment rule as portal-ingested leads).
  let visitAt: string | null = null;
  let visitOwnerId: string | null = null;
  if (isSiteVisit) {
    visitAt = body.preferred_at
      ? parseVisitTime(body.preferred_at)
      : new Date(Date.now() + 86400000).toISOString();
    if (!visitAt) {
      return NextResponse.json({ error: "Please pick a valid visit date and time" }, { status: 400 });
    }
    const assignment = await assignLeadOwner({
      accountId,
      preferredLocation: body.preferred_location ? String(body.preferred_location) : null,
      listingId: listing?.id ?? null,
    });
    visitOwnerId = assignment.userId;
  }

  const intent = body.intent ? String(body.intent) : null;
  const brand =
    (body.brand_id ? String(body.brand_id) : null) ||
    listing?.brand_id ||
    (await getDefaultBrand(accountId))?.id ||
    null;

  const lead = await sqlOne<{ id: string }>(
    `insert into leads (
      account_id, name, mobile, whatsapp_number, email, interested_type,
      preferred_location, budget_min, budget_max, intent, message, listing_id,
      source, source_channel, source_detail, status, priority, consent, whatsapp_consent,
      brand_id, project_id, assigned_to_user_id
    ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,'medium',true,$17,$18,$19,$20)
    returning id`,
    [
      accountId,
      name,
      mobile,
      body.whatsapp_number ?? mobile,
      body.email ?? null,
      body.interested_type ?? null,
      body.preferred_location ?? null,
      body.budget_min != null && body.budget_min !== "" ? Number(body.budget_min) : null,
      body.budget_max != null && body.budget_max !== "" ? Number(body.budget_max) : null,
      intent && ["buy", "rent", "lease", "sell"].includes(intent) ? intent : null,
      body.message ?? null,
      listing?.id ?? null,
      source,
      source,
      body.source_detail ? String(body.source_detail) : null,
      status,
      Boolean(body.whatsapp_consent),
      brand,
      body.project_id ? String(body.project_id) : listing?.project_id ?? null,
      visitOwnerId,
    ],
  );

  if (lead?.id) {
    await sql(
      `insert into lead_activities (account_id, lead_id, activity_type, body)
       values ($1,$2,'created',$3)`,
      [accountId, lead.id, `Lead captured from ${source}`],
    );

    await recordConsent({
      accountId,
      leadId: lead.id,
      mobile,
      email: body.email ? String(body.email) : null,
      purpose: "property_enquiry",
      channel: source === "whatsapp" ? "whatsapp" : source === "meta_ads" ? "meta_ads" : "website",
      granted: true,
      source,
    });

    if (isCallback) {
      await sql(
        `insert into callback_requests (account_id, lead_id, customer_name, phone, preferred_at, query, status)
         values ($1,$2,$3,$4,$5,$6,'pending')`,
        [
          accountId,
          lead.id,
          name,
          mobile,
          body.preferred_at ? String(body.preferred_at) : null,
          body.message ? String(body.message) : null,
        ],
      );
    }

    let visitId: string | null = null;
    if (isSiteVisit && visitAt) {
      const visit = await scheduleLeadVisit({
        accountId,
        leadId: lead.id,
        scheduledAt: visitAt,
        listingId: listing?.id ?? null,
        agentId: visitOwnerId,
        notes: body.message ? String(body.message) : null,
        visitorsCount: body.visitors_count != null ? Number(body.visitors_count) : 1,
        alwaysCreate: true,
      });
      visitId = visit?.id ?? null;
      await sql(
        `insert into lead_activities (account_id, lead_id, activity_type, body, meta)
         values ($1,$2,'site_visit_scheduled','Site visit requested at enquiry',$3::jsonb)`,
        [accountId, lead.id, JSON.stringify({ visit_id: visitId, scheduled_at: visitAt })],
      );
    }

    await sql(
      `insert into website_events (account_id, event_type, path, listing_id, source, meta)
       values ($1,'form_submit',$2,$3,$4,$5::jsonb)`,
      [
        accountId,
        body.path ? String(body.path) : null,
        listing?.id ?? null,
        source,
        JSON.stringify({ lead_id: lead.id }),
      ],
    );

    // Phase 11: enqueue journey jobs for eligible sources. Engine still enforces consent.
    if (isWelcomeEligibleSource(source)) {
      await fireAutomationTrigger({
        accountId,
        triggerKey: "lead_created",
        leadId: lead.id,
        payload: { source, channel: source },
      });
      if (isSiteVisit) {
        await fireAutomationTrigger({
          accountId,
          triggerKey: "site_visit_scheduled",
          leadId: lead.id,
          visitId,
          payload: { source, scheduled_at: visitAt },
        });
      }
    }
  }

  revalidatePath("/portal/leads");
  revalidatePath("/portal/visits");
  revalidatePath("/portal");
  return NextResponse.json({ ok: true, lead }, { status: 201 });
}
