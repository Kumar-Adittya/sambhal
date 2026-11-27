import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { getDealerContext } from "@/lib/session";
import { getQuotations } from "@/lib/queries";
import { calcQuotationTotal } from "@/lib/utils";

export async function GET() {
  await ensureSeeded();
  const { account } = await getDealerContext();
  const quotations = await getQuotations(account.id);
  return NextResponse.json({ quotations });
}

export async function POST(request: Request) {
  await ensureSeeded();
  const { account } = await getDealerContext();
  const body = (await request.json()) as Record<string, unknown>;

  const count = await sqlOne<{ c: number }>(
    `select count(*)::int as c from quotations where account_id=$1`,
    [account.id],
  );
  const quotation_number =
    String(body.quotation_number || "") ||
    `Q-${new Date().getFullYear()}-${String((count?.c || 0) + 1).padStart(4, "0")}`;

  const fields = {
    property_price: Number(body.property_price || 0),
    negotiated_price: Number(body.negotiated_price || body.property_price || 0),
    brokerage: Number(body.brokerage || 0),
    registration_charges: Number(body.registration_charges || 0),
    maintenance: Number(body.maintenance || 0),
    additional_charges: Number(body.additional_charges || 0),
    discount: Number(body.discount || 0),
    taxes: Number(body.taxes || 0),
  };
  const total = calcQuotationTotal(fields);

  const quotation = await sqlOne(
    `insert into quotations (
      account_id, lead_id, listing_id, template_id, quotation_number,
      property_price, negotiated_price, brokerage, registration_charges,
      maintenance, additional_charges, discount, taxes, total,
      payment_terms, validity_date, special_instructions, terms, status
    ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)
    returning *`,
    [
      account.id,
      body.lead_id ?? null,
      body.listing_id ?? null,
      String(body.template_id || "professional"),
      quotation_number,
      fields.property_price,
      fields.negotiated_price,
      fields.brokerage,
      fields.registration_charges,
      fields.maintenance,
      fields.additional_charges,
      fields.discount,
      fields.taxes,
      total,
      body.payment_terms ?? null,
      body.validity_date ?? null,
      body.special_instructions ?? null,
      body.terms ?? null,
      String(body.status || "draft"),
    ],
  );

  revalidatePath("/portal/quotations");
  return NextResponse.json({ quotation }, { status: 201 });
}

export async function PATCH(request: Request) {
  await ensureSeeded();
  const { account } = await getDealerContext();
  const body = (await request.json()) as Record<string, unknown>;
  if (!body.id) return NextResponse.json({ error: "id required" }, { status: 400 });

  const existing = await sqlOne<Record<string, unknown>>(
    `select * from quotations where account_id=$1 and id=$2`,
    [account.id, body.id],
  );
  if (!existing) return NextResponse.json({ error: "not found" }, { status: 404 });

  const fields = {
    property_price: Number(body.property_price ?? existing.property_price ?? 0),
    negotiated_price: Number(body.negotiated_price ?? existing.negotiated_price ?? 0),
    brokerage: Number(body.brokerage ?? existing.brokerage ?? 0),
    registration_charges: Number(
      body.registration_charges ?? existing.registration_charges ?? 0,
    ),
    maintenance: Number(body.maintenance ?? existing.maintenance ?? 0),
    additional_charges: Number(body.additional_charges ?? existing.additional_charges ?? 0),
    discount: Number(body.discount ?? existing.discount ?? 0),
    taxes: Number(body.taxes ?? existing.taxes ?? 0),
  };
  const total = calcQuotationTotal(fields);

  const quotation = await sqlOne(
    `update quotations set
      lead_id = coalesce($3, lead_id),
      listing_id = coalesce($4, listing_id),
      template_id = coalesce($5, template_id),
      property_price = $6,
      negotiated_price = $7,
      brokerage = $8,
      registration_charges = $9,
      maintenance = $10,
      additional_charges = $11,
      discount = $12,
      taxes = $13,
      total = $14,
      status = coalesce($15, status),
      validity_date = coalesce($16, validity_date),
      payment_terms = coalesce($17, payment_terms),
      special_instructions = coalesce($18, special_instructions),
      terms = coalesce($19, terms),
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
      fields.brokerage,
      fields.registration_charges,
      fields.maintenance,
      fields.additional_charges,
      fields.discount,
      fields.taxes,
      total,
      body.status ?? null,
      body.validity_date ?? null,
      body.payment_terms ?? null,
      body.special_instructions ?? null,
      body.terms ?? null,
    ],
  );

  revalidatePath("/portal/quotations");
  revalidatePath(`/portal/quotations/${String(body.id)}`);
  return NextResponse.json({ quotation });
}
