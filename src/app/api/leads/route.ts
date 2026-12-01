import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { getAccountBySlug, getDealerContext } from "@/lib/session";
import { getLeads } from "@/lib/queries";
import { getDefaultBrand } from "@/lib/brands";
import { normalizeLeadSource, normalizeLeadStatus } from "@/lib/crm/lead-statuses";
import { recordConsent } from "@/lib/privacy/consent";

export async function GET(request: Request) {
  await ensureSeeded();
  const { account } = await getDealerContext();
  const url = new URL(request.url);
  const leads = await getLeads(account.id, {
    status: url.searchParams.get("status") || undefined,
    q: url.searchParams.get("q") || undefined,
    source: url.searchParams.get("source") || undefined,
    brandId: url.searchParams.get("brand_id") || undefined,
  });
  return NextResponse.json({ leads });
}

export async function POST(request: Request) {
  await ensureSeeded();
  const body = (await request.json()) as Record<string, unknown>;

  let accountId: string | undefined;
  if (body.slug) {
    const acct = await getAccountBySlug(String(body.slug));
    accountId = acct?.id;
  }
  if (!accountId && (body.account_id || body.accountId)) {
    accountId = String(body.account_id || body.accountId);
  }
  if (!accountId) {
    try {
      const ctx = await getDealerContext();
      accountId = ctx.account.id;
    } catch {
      accountId = undefined;
    }
  }
  if (!accountId) {
    return NextResponse.json({ error: "account not found" }, { status: 404 });
  }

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
      brand_id, project_id
    ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,'medium',true,$17,$18,$19)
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

    if (isSiteVisit) {
      await sql(
        `insert into visits (account_id, listing_id, lead_id, customer_name, customer_phone, scheduled_at, status, notes, visitors_count)
         values ($1,$2,$3,$4,$5,$6,'scheduled',$7,$8)`,
        [
          accountId,
          listing?.id ?? null,
          lead.id,
          name,
          mobile,
          body.preferred_at
            ? String(body.preferred_at)
            : new Date(Date.now() + 86400000).toISOString(),
          body.message ? String(body.message) : null,
          body.visitors_count != null ? Number(body.visitors_count) : 1,
        ],
      );
      await sql(
        `insert into lead_activities (account_id, lead_id, activity_type, body)
         values ($1,$2,'site_visit_scheduled','Site visit requested at enquiry')`,
        [accountId, lead.id],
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
  }

  revalidatePath("/portal/leads");
  revalidatePath("/portal");
  return NextResponse.json({ ok: true, lead }, { status: 201 });
}
