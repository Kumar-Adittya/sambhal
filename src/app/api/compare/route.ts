import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { randomUUID } from "node:crypto";
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { getApiDealerContext } from "@/lib/session";

export async function POST(request: Request) {
  await ensureSeeded();
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account } = _apiCtx;
  const body = (await request.json()) as { listing_ids?: string[] };
  const ids = Array.isArray(body.listing_ids) ? body.listing_ids.filter(Boolean) : [];
  if (ids.length < 2 || ids.length > 4) {
    return NextResponse.json({ error: "pick 2-4 listings" }, { status: 400 });
  }

  const comparison = await sqlOne(
    `insert into property_comparisons (account_id, share_token, listing_ids)
     values ($1,$2,$3) returning *`,
    [account.id, randomUUID().replace(/-/g, "").slice(0, 12), ids],
  );

  revalidatePath("/portal/compare");
  return NextResponse.json({ comparison }, { status: 201 });
}

export async function DELETE(request: Request) {
  await ensureSeeded();
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account } = _apiCtx;
  const body = (await request.json()) as { id?: string };
  if (!body.id) return NextResponse.json({ error: "id required" }, { status: 400 });
  await sql(`delete from property_comparisons where account_id=$1 and id=$2`, [
    account.id,
    body.id,
  ]);
  revalidatePath("/portal/compare");
  return NextResponse.json({ ok: true });
}
