import { NextResponse } from "next/server";
import { ensureSeeded, sql } from "@/lib/db";

export async function POST(request: Request) {
  await ensureSeeded();
  const body = await request.json();
  const accountId = body.account_id || body.accountId;
  const cta = String(body.cta || body.source || "")
    .replace(/^cta_/, "");
  if (!accountId || !cta) {
    return NextResponse.json({ error: "account_id and cta required" }, { status: 400 });
  }

  const listingId = body.listing_id || body.listingId || null;

  await sql(
    `insert into website_events (account_id, event_type, path, listing_id, source, campaign_key, meta)
     values ($1,$2,$3,$4,$5,$6,$7::jsonb)`,
    [
      accountId,
      `cta_${cta}`,
      body.path || null,
      listingId,
      body.event_source || "website",
      body.campaign_key || null,
      JSON.stringify({ cta }),
    ],
  );

  if (listingId && (body.event_source === "qr" || body.source === "qr")) {
    await sql(
      `update property_qr_codes set enquiry_count = enquiry_count + 1
       where account_id = $1 and listing_id = $2`,
      [accountId, listingId],
    );
  }

  return NextResponse.json({ ok: true });
}
