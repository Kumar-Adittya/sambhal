import { NextResponse } from "next/server";
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { getAccountBySlug } from "@/lib/session";
import { enforceRateLimit } from "@/lib/security/enforce-rate-limit";

export async function POST(request: Request) {
  await ensureSeeded();
  const body = (await request.json().catch(() => null)) as {
    accountId?: string;
    account_id?: string;
    slug?: string;
    source?: string;
    cta?: string;
    listingId?: string | null;
    listing_id?: string | null;
    path?: string;
    event_source?: string;
    campaign_key?: string;
  } | null;

  if (!body) {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  // Resolve tenant via slug / path only — ignore raw account_id from anonymous clients.
  let accountId: string | undefined;
  if (body.slug) {
    const acct = await getAccountBySlug(String(body.slug));
    if (acct?.id) accountId = acct.id;
  }
  if (!accountId && body.path) {
    const m = String(body.path).match(/^\/site\/([^/]+)/);
    if (m?.[1]) {
      const acct = await getAccountBySlug(m[1]);
      if (acct?.id) accountId = acct.id;
    }
  }

  const source = String(body.source || body.cta || "").trim();
  if (!accountId || !source) {
    return NextResponse.json({ error: "slug/path and source required" }, { status: 400 });
  }

  const limited = enforceRateLimit(request, "public_microsite", accountId);
  if (limited) return limited;

  const eventType = source.startsWith("cta_") ? source : `cta_${source.replace(/^cta_/, "")}`;
  const listingId = body.listingId ?? body.listing_id ?? null;
  const path = body.path ? String(body.path) : null;

  // Ensure listing belongs to this account when provided (avoids cross-db id mismatches)
  let safeListingId: string | null = null;
  if (listingId) {
    const row = await sqlOne<{ id: string }>(
      `select id from listings where id = $1 and account_id = $2`,
      [listingId, accountId],
    );
    safeListingId = row?.id ?? null;
  }

  await sql(
    `insert into website_events (account_id, event_type, path, listing_id, source, campaign_key, meta)
     values ($1,$2,$3,$4,$5,$6,$7::jsonb)`,
    [
      accountId,
      eventType,
      path,
      safeListingId,
      body.event_source || "website",
      body.campaign_key || null,
      JSON.stringify({ cta: source }),
    ],
  );

  if (safeListingId && (body.event_source === "qr" || source === "qr")) {
    await sql(
      `update property_qr_codes set enquiry_count = enquiry_count + 1
       where account_id = $1 and listing_id = $2`,
      [accountId, safeListingId],
    );
  }

  return NextResponse.json({ ok: true });
}
