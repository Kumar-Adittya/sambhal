import Link from "next/link";
import { notFound } from "next/navigation";
import { QuotationForm } from "@/components/forms/quotation-form";
import { QuotationActions } from "@/components/quotations/quotation-actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Lock, Pencil } from "lucide-react";
import { PageHeader } from "@/components/portal/page-header";
import { QuotationDocument } from "@/components/quotations/quotation-document";
import { quotationStatus, templateGuide } from "@/components/quotations/template-guide";
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { STANDARD_QUOTATION_TEMPLATES, type QuotationExportInput } from "@/lib/quotation";
import { getLeads, getListings, getQuotation } from "@/lib/queries";
import { getDealerContext } from "@/lib/session";
import { formatDate, formatInr } from "@/lib/utils";

export default async function QuotationDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await ensureSeeded();
  const { id } = await params;
  const editing = (await searchParams).edit === "1";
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

  const guide = templateGuide(quotation.template_id);
  const st = quotationStatus(quotation.status);
  const formProps = {
    dealerName: profile?.business_name || undefined,
    dealerPhone: profile?.whatsapp_number || profile?.mobile || undefined,
    leads: leads.map((l) => ({
      id: l.id,
      label: `${l.name} · ${l.whatsapp_number || l.mobile}`,
      name: l.name,
      phone: l.whatsapp_number || l.mobile,
    })),
    listings: listings.map((l) => ({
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
    })),
    templates,
  };

  if (editing) {
    return (
      <div className="space-y-5 animate-rise">
        <div className="space-y-2">
          <BackLink href={`/portal/quotations/${quotation.id}`}>{quotation.quotation_number}</BackLink>
          <PageHeader
            title={`Edit ${quotation.quotation_number}`}
            description="Jump to any step to change it. Your changes are saved only when you press Save."
          />
        </div>
        <QuotationForm
          mode="edit"
          initial={quotation as unknown as Record<string, unknown>}
          cancelHref={`/portal/quotations/${quotation.id}`}
          {...formProps}
        />
      </div>
    );
  }

  return (
    <div className="space-y-5 animate-rise">
      <div className="space-y-2">
        <BackLink href="/portal/quotations">Quotations</BackLink>
        <PageHeader
          title={
            <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
              {quotation.quotation_number}
              <Badge tone={st.tone}>{st.label}</Badge>
            </span>
          }
          description={[
            guide.short,
            quotation.recipient_name ? `for ${quotation.recipient_name}` : null,
            `created ${formatDate(quotation.created_at)}`,
          ]
            .filter(Boolean)
            .join(" · ")}
          actions={
            <Button asChild variant="outline">
              <Link href={`/portal/quotations/${quotation.id}?edit=1`}>
                <Pencil /> Edit quotation
              </Link>
            </Button>
          }
        />
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 rounded-xl bg-muted p-2 sm:p-4">
          <QuotationDocument data={{ ...exportPayload, created_at: quotation.created_at }} />
        </div>
        <div className="order-first space-y-4 lg:order-none lg:sticky lg:top-20">
          <QuotationActions
            quotationId={quotation.id}
            exportPayload={exportPayload}
            initialPhone={quotation.recipient_whatsapp || undefined}
          />
          <dl className="divide-y divide-border rounded-xl border border-border bg-card text-sm">
            <div className="flex justify-between gap-3 px-4 py-2.5">
              <dt className="text-muted-foreground">All-in total</dt>
              <dd className="font-semibold tabular-nums text-foreground">{formatInr(Number(quotation.total))}</dd>
            </div>
            <div className="flex justify-between gap-3 px-4 py-2.5">
              <dt className="text-muted-foreground">Valid till</dt>
              <dd className="text-foreground">{formatDate(quotation.validity_date)}</dd>
            </div>
            <div className="flex justify-between gap-3 px-4 py-2.5">
              <dt className="text-muted-foreground">Stage</dt>
              <dd className="text-right text-foreground">
                {st.label}
                {st.help ? <span className="block text-xs text-muted-foreground">{st.help}</span> : null}
              </dd>
            </div>
          </dl>
          {quotation.dealer_notes ? (
            <div className="rounded-xl border border-dashed border-border p-4 text-sm">
              <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <Lock className="h-3.5 w-3.5" aria-hidden /> Private note
              </p>
              <p className="mt-1 whitespace-pre-line text-foreground">{quotation.dealer_notes}</p>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function BackLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-1 rounded-sm text-sm text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> {children}
    </Link>
  );
}
