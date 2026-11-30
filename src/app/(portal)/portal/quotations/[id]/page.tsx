import Link from "next/link";
import { notFound } from "next/navigation";
import { QuotationForm } from "@/components/forms/quotation-form";
import { QuotationActions } from "@/components/quotations/quotation-actions";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { STANDARD_QUOTATION_TEMPLATES, type QuotationExportInput } from "@/lib/quotation";
import { getLeads, getListings, getQuotation } from "@/lib/queries";
import { getDealerContext } from "@/lib/session";
import { formatInr } from "@/lib/utils";

export default async function QuotationDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await ensureSeeded();
  const { id } = await params;
  const { account, profile } = await getDealerContext();
  const quotation = await getQuotation(account.id, id);
  if (!quotation) notFound();

  const [leads, listings, dbTemplates, joined] = await Promise.all([
    getLeads(account.id),
    getListings(account.id),
    sql<{ id: string; name: string; description: string }>(
      `select id, name, description from quotation_templates order by id`,
    ),
    sqlOne<QuotationExportInput>(
      `select
        q.quotation_number,
        q.template_id,
        q.status,
        q.recipient_name,
        q.recipient_whatsapp,
        q.property_price,
        q.negotiated_price,
        q.token_amount,
        q.booking_amount,
        q.brokerage,
        q.registration_charges,
        q.stamp_duty,
        q.maintenance,
        q.parking_charges,
        q.legal_charges,
        q.additional_charges,
        q.taxes,
        q.discount,
        q.total,
        q.payment_terms,
        q.validity_date,
        q.possession_timeline,
        q.special_instructions,
        q.terms,
        q.include_visit_invite,
        l.property_code,
        l.title as property_title,
        l.locality as property_locality,
        l.city as property_city,
        l.property_type,
        l.bhk,
        l.area,
        l.area_unit,
        p.business_name as dealer_name,
        coalesce(p.whatsapp_number, p.mobile) as dealer_phone
       from quotations q
       left join listings l on l.id = q.listing_id
       left join dealer_profiles p on p.account_id = q.account_id
       where q.account_id=$1 and q.id=$2`,
      [account.id, id],
    ),
  ]);

  const templates =
    dbTemplates.length > 0
      ? dbTemplates
      : STANDARD_QUOTATION_TEMPLATES.map((t) => ({
          id: t.id,
          name: t.name,
          description: t.description,
        }));

  const exportPayload: QuotationExportInput = joined || {
    quotation_number: quotation.quotation_number,
    template_id: quotation.template_id,
    status: quotation.status,
    recipient_name: quotation.recipient_name,
    recipient_whatsapp: quotation.recipient_whatsapp,
    property_price: Number(quotation.property_price),
    negotiated_price: Number(quotation.negotiated_price),
    token_amount: Number(quotation.token_amount || 0),
    booking_amount: Number(quotation.booking_amount || 0),
    brokerage: Number(quotation.brokerage),
    registration_charges: Number(quotation.registration_charges),
    stamp_duty: Number(quotation.stamp_duty || 0),
    maintenance: Number(quotation.maintenance),
    parking_charges: Number(quotation.parking_charges || 0),
    legal_charges: Number(quotation.legal_charges || 0),
    additional_charges: Number(quotation.additional_charges),
    taxes: Number(quotation.taxes),
    discount: Number(quotation.discount),
    total: Number(quotation.total),
    payment_terms: quotation.payment_terms,
    validity_date: quotation.validity_date,
    possession_timeline: quotation.possession_timeline,
    special_instructions: quotation.special_instructions,
    terms: quotation.terms,
    include_visit_invite: quotation.include_visit_invite,
    dealer_name: profile?.business_name,
    dealer_phone: profile?.whatsapp_number || profile?.mobile,
  };

  return (
    <div className="space-y-4 animate-rise">
      <div>
        <Link href="/portal/quotations" className="text-sm text-[var(--muted-foreground)] hover:underline">
          ← Quotations
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold leading-8 tracking-tight text-foreground">
            {quotation.quotation_number}
          </h1>
          <Badge>{quotation.status}</Badge>
          <span className="text-lg font-semibold tracking-tight text-foreground">
            {formatInr(Number(quotation.total))}
          </span>
        </div>
      </div>

      <QuotationActions
        quotationId={quotation.id}
        exportPayload={exportPayload}
        initialPhone={quotation.recipient_whatsapp || undefined}
      />

      <Card>
        <CardHeader>
          <CardTitle className="font-display">Edit quotation</CardTitle>
        </CardHeader>
        <CardContent>
          <QuotationForm
            mode="edit"
            initial={quotation as unknown as Record<string, unknown>}
            dealerName={profile?.business_name || undefined}
            dealerPhone={profile?.whatsapp_number || profile?.mobile || undefined}
            leads={leads.map((l) => ({
              id: l.id,
              label: `${l.name} · ${l.whatsapp_number || l.mobile}`,
              name: l.name,
              phone: l.whatsapp_number || l.mobile,
            }))}
            listings={listings.map((l) => ({
              id: l.id,
              label: `${l.property_code} · ${l.title}`,
              price: Number(l.price),
              title: l.title,
              property_code: l.property_code,
              locality: l.locality,
              city: l.city,
              property_type: l.property_type,
              bhk: l.bhk,
              area: l.area,
              area_unit: l.area_unit,
            }))}
            templates={templates}
          />
        </CardContent>
      </Card>
    </div>
  );
}
