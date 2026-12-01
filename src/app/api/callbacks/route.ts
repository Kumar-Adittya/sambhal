import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { ensureSeeded, sqlOne } from "@/lib/db";
import { getApiDealerContext } from "@/lib/session";
import { getCallbacks } from "@/lib/queries";

export async function GET(request: Request) {
  await ensureSeeded();
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account } = _apiCtx;
  const status = new URL(request.url).searchParams.get("status") || undefined;
  const callbacks = await getCallbacks(account.id, status);
  return NextResponse.json({ callbacks });
}

export async function POST(request: Request) {
  await ensureSeeded();
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account } = _apiCtx;
  const body = (await request.json()) as Record<string, unknown>;
  const customer_name = String(body.customer_name || "").trim();
  const phone = String(body.phone || "").trim();
  if (!customer_name || !phone) {
    return NextResponse.json({ error: "customer_name and phone required" }, { status: 400 });
  }

  const row = await sqlOne(
    `insert into callback_requests (
      account_id, lead_id, customer_name, phone, preferred_at, query, status, notes
    ) values ($1,$2,$3,$4,$5,$6,'pending',$7)
    returning *`,
    [
      account.id,
      body.lead_id ?? null,
      customer_name,
      phone,
      body.preferred_at ?? null,
      body.query ?? null,
      body.notes ?? null,
    ],
  );

  revalidatePath("/portal/callbacks");
  return NextResponse.json({ callback: row }, { status: 201 });
}

export async function PATCH(request: Request) {
  await ensureSeeded();
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account } = _apiCtx;
  const body = (await request.json()) as Record<string, unknown>;
  if (!body.id) return NextResponse.json({ error: "id required" }, { status: 400 });

  const row = await sqlOne(
    `update callback_requests set
      status = coalesce($3, status),
      notes = coalesce($4, notes),
      next_follow_up_at = coalesce($5, next_follow_up_at),
      updated_at = now()
     where account_id=$1 and id=$2
     returning *`,
    [
      account.id,
      body.id,
      body.status ?? null,
      body.notes ?? null,
      body.next_follow_up_at ?? null,
    ],
  );

  revalidatePath("/portal/callbacks");
  revalidatePath("/portal");
  return NextResponse.json({ callback: row });
}
