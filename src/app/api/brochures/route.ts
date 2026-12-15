import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { randomUUID } from "node:crypto";
import { ensureSeeded, sqlOne } from "@/lib/db";
import { getApiDealerContext } from "@/lib/session";
import { cleanDetails } from "./details";

export async function POST(request: Request) {
  await ensureSeeded();
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account } = _apiCtx;
  const body = (await request.json()) as { listing_id?: string; details?: unknown };
  if (!body.listing_id) {
    return NextResponse.json({ error: "listing_id required" }, { status: 400 });
  }
  const details = cleanDetails(body.details);
  if (!details.ok) return NextResponse.json({ error: details.error }, { status: 400 });

  const listing = await sqlOne(`select id from listings where account_id=$1 and id=$2`, [
    account.id,
    body.listing_id,
  ]);
  if (!listing) return NextResponse.json({ error: "listing not found" }, { status: 404 });

  const token = randomUUID().replace(/-/g, "").slice(0, 16);
  const brochure = await sqlOne(
    `insert into brochures (account_id, listing_id, public_token, pdf_url, details)
     values ($1,$2,$3,$4,$5::jsonb)
     returning *`,
    [account.id, body.listing_id, token, `/api/brochures/${token}`, details.json],
  );

  revalidatePath("/portal/brochures");
  return NextResponse.json({ brochure }, { status: 201 });
}
