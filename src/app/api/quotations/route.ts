import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { ensureSeeded, sqlOne } from "@/lib/db";
import { getApiDealerContext } from "@/lib/session";
import { getQuotations } from "@/lib/queries";
import { calcQuotationTotal } from "@/lib/utils";

function moneyFields(body: Record<string, unknown>, existing?: Record<string, unknown>) {
  const n = (key: string, fallback = 0) =>
    Number(body[key] ?? existing?.[key] ?? fallback);
  return {
    property_price: n("property_price"),
    negotiated_price: n("negotiated_price", n("property_price")),
    token_amount: n("token_amount"),
    booking_amount: n("booking_amount"),
    brokerage: n("brokerage"),
    registration_charges: n("registration_charges"),
    stamp_duty: n("stamp_duty"),
    maintenance: n("maintenance"),
    parking_charges: n("parking_charges"),
    legal_charges: n("legal_charges"),
    additional_charges: n("additional_charges"),
    discount: n("discount"),
    taxes: n("taxes"),
  };
}

export async function GET(request: Request) {
  await ensureSeeded();
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account } = _apiCtx;
  const url = new URL(request.url);
  const q = url.searchParams.get("q") || undefined;
  const limit = url.searchParams.get("limit")
    ? Number(url.searchParams.get("limit"))
    : undefined;
  const quotations = await getQuotations(account.id, { q, limit });
  return NextResponse.json({ quotations });
}

export async function POST(request: Request) {
  await ensureSeeded();
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account } = _apiCtx;
  const body = (await request.json()) as Record<string, unknown>;

  const count = await sqlOne<{ c: number }>(
    `select count(*)::int as c from quotations where account_id=$1`,
    [account.id],
  );
  const quotation_number =
    String(body.quotation_number || "") ||
    `Q-${new Date().getFullYear()}-${String((count?.c || 0) + 1).padStart(4, "0")}`;

  const fields = moneyFields(body);
  const total = calcQuotationTotal(fields);

  const quotation = await sqlOne(
    `insert into quotations (
      account_id, lead_id, listing_id, template_id, quotation_number,
      property_price, negotiated_price, token_amount, booking_amount,
      brokerage, registration_charges, stamp_duty, maintenance,
      parking_charges, legal_charges, additional_charges, discount, taxes, total,
      payment_terms, validity_date, special_instructions, terms,
      possession_timeline, dealer_notes, recipient_name, recipient_whatsapp,
      include_visit_invite, status
    ) values (
      $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,
      $20,$21,$22,$23,$24,$25,$26,$27,$28,$29
    )
    returning *`,
    [
      account.id,
      body.lead_id ?? null,
      body.listing_id ?? null,
      String(body.template_id || "professional"),
      quotation_number,
      fields.property_price,
      fields.negotiated_price,
      fields.token_amount,
      fields.booking_amount,
      fields.brokerage,
      fields.registration_charges,
      fields.stamp_duty,
      fields.maintenance,
      fields.parking_charges,
      fields.legal_charges,
      fields.additional_charges,
      fields.discount,
      fields.taxes,
      total,
      body.payment_terms ?? null,
      body.validity_date ?? null,
      body.special_instructions ?? null,
      body.terms ?? null,
      body.possession_timeline ?? null,
      body.dealer_notes ?? null,
      body.recipient_name ?? null,
      body.recipient_whatsapp ?? null,
      Boolean(body.include_visit_invite),
      String(body.status || "draft"),
    ],
  );

  revalidatePath("/portal/quotations");
  return NextResponse.json({ quotation }, { status: 201 });
}

export async function PATCH(request: Request) {
  await ensureSeeded();
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account } = _apiCtx;
  const body = (await request.json()) as Record<string, unknown>;
  if (!body.id) return NextResponse.json({ error: "id required" }, { status: 400 });

  const existing = await sqlOne<Record<string, unknown>>(
    `select * from quotations where account_id=$1 and id=$2`,
    [account.id, body.id],
  );
  if (!existing) return NextResponse.json({ error: "not found" }, { status: 404 });

  const fields = moneyFields(body, existing);
  const total = calcQuotationTotal(fields);

  const quotation = await sqlOne(
    `update quotations set
      lead_id = coalesce($3, lead_id),
      listing_id = coalesce($4, listing_id),
      template_id = coalesce($5, template_id),
      property_price = $6,
      negotiated_price = $7,
      token_amount = $8,
      booking_amount = $9,
      brokerage = $10,
      registration_charges = $11,
      stamp_duty = $12,
      maintenance = $13,
      parking_charges = $14,
      legal_charges = $15,
      additional_charges = $16,
      discount = $17,
      taxes = $18,
      total = $19,
      status = coalesce($20, status),
      validity_date = coalesce($21, validity_date),
      payment_terms = coalesce($22, payment_terms),
      special_instructions = coalesce($23, special_instructions),
      terms = coalesce($24, terms),
      possession_timeline = coalesce($25, possession_timeline),
      dealer_notes = coalesce($26, dealer_notes),
      recipient_name = coalesce($27, recipient_name),
      recipient_whatsapp = coalesce($28, recipient_whatsapp),
      include_visit_invite = coalesce($29, include_visit_invite),
      updated_at = now()
     where account_id=$1 and id=$2
     returning *`,
    [
      account.id,
      body.id,
      body.lead_id ?? null,
      body.listing_id ?? null,
      body.template_id ?? null,
      fields.property_price,
      fields.negotiated_price,
      fields.token_amount,
      fields.booking_amount,
      fields.brokerage,
      fields.registration_charges,
      fields.stamp_duty,
      fields.maintenance,
      fields.parking_charges,
      fields.legal_charges,
      fields.additional_charges,
      fields.discount,
      fields.taxes,
      total,
      body.status ?? null,
      body.validity_date ?? null,
      body.payment_terms ?? null,
      body.special_instructions ?? null,
      body.terms ?? null,
      body.possession_timeline ?? null,
      body.dealer_notes ?? null,
      body.recipient_name ?? null,
      body.recipient_whatsapp ?? null,
      body.include_visit_invite != null ? Boolean(body.include_visit_invite) : null,
    ],
  );

  revalidatePath("/portal/quotations");
  revalidatePath(`/portal/quotations/${String(body.id)}`);
  return NextResponse.json({ quotation });
}
