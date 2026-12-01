import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { ensureSeeded, sqlOne } from "@/lib/db";
import { getApiDealerContext } from "@/lib/session";
import { getVisits } from "@/lib/queries";
import { onVisitCompleted, onVisitScheduled } from "@/lib/whatsapp/visits";

export async function GET() {
  await ensureSeeded();
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account } = _apiCtx;
  const visits = await getVisits(account.id);
  return NextResponse.json({ visits });
}

export async function POST(request: Request) {
  await ensureSeeded();
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account } = _apiCtx;
  const body = (await request.json()) as Record<string, unknown>;

  const customer_name = String(body.customer_name || "").trim();
  const customer_phone = String(body.customer_phone || "").trim();
  const scheduled_at = String(body.scheduled_at || "");
  if (!customer_name || !customer_phone || !scheduled_at) {
    return NextResponse.json(
      { error: "customer_name, customer_phone, scheduled_at required" },
      { status: 400 },
    );
  }

  const visit = await sqlOne<{ id: string }>(
    `insert into visits (
      account_id, listing_id, lead_id, customer_name, customer_phone,
      scheduled_at, duration_minutes, status, notes, visitors_count
    ) values ($1,$2,$3,$4,$5,$6,$7,'scheduled',$8,$9)
    returning *`,
    [
      account.id,
      body.listing_id ?? null,
      body.lead_id ?? null,
      customer_name,
      customer_phone,
      scheduled_at,
      Number(body.duration_minutes || 45),
      body.notes ?? null,
      Number(body.visitors_count || 1),
    ],
  );

  if (visit?.id) {
    await onVisitScheduled({
      accountId: account.id,
      visitId: visit.id,
      demo: account.is_demo,
    });
  }

  revalidatePath("/portal/visits");
  revalidatePath("/portal");
  return NextResponse.json({ visit }, { status: 201 });
}

export async function PATCH(request: Request) {
  await ensureSeeded();
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account } = _apiCtx;
  const body = (await request.json()) as Record<string, unknown>;
  if (!body.id) return NextResponse.json({ error: "id required" }, { status: 400 });

  const visit = await sqlOne<{ id: string; status: string }>(
    `update visits set
      status = coalesce($3, status),
      outcome = coalesce($4, outcome),
      notes = coalesce($5, notes),
      scheduled_at = coalesce($6, scheduled_at),
      feedback = coalesce($7, feedback),
      updated_at = now()
     where account_id=$1 and id=$2
     returning *`,
    [
      account.id,
      body.id,
      body.status ?? null,
      body.outcome ?? null,
      body.notes ?? null,
      body.scheduled_at ?? null,
      body.feedback ?? null,
    ],
  );

  if (visit && body.status === "completed") {
    await onVisitCompleted({
      accountId: account.id,
      visitId: String(body.id),
      outcome: body.outcome ? String(body.outcome) : null,
      feedback: body.feedback ? String(body.feedback) : null,
      demo: account.is_demo,
    });
  } else if (visit && body.scheduled_at) {
    await onVisitScheduled({
      accountId: account.id,
      visitId: String(body.id),
      demo: account.is_demo,
    });
  }

  revalidatePath("/portal/visits");
  return NextResponse.json({ visit });
}
