import Link from "next/link";
import { QuotationForm } from "@/components/forms/quotation-form";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/portal/page-header";
import { ensureSeeded, sql } from "@/lib/db";
import { STANDARD_QUOTATION_TEMPLATES } from "@/lib/quotation";
import { getLeads, getListings } from "@/lib/queries";
import { getDealerContext } from "@/lib/session";

export default async function NewQuotationPage() {
  await ensureSeeded();
  const { account, profile } = await getDealerContext();
  const [leads, listings, dbTemplates] = await Promise.all([
    getLeads(account.id),
    getListings(account.id, { activeOnly: true }),
    sql<{ id: string; name: string; description: string }>(
      `select id, name, description from quotation_templates order by id`,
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

  return (
    <div className="space-y-5 animate-rise">
      <div className="space-y-2">
        <Link
          href="/portal/quotations"
          className="inline-flex items-center gap-1 rounded-sm text-sm text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> Quotations
        </Link>
        <PageHeader
          title="New quotation"
          description="Five short steps: pick a template, the property and buyer, the price, the terms, then check it before you save or send."
        />
      </div>
      <QuotationForm
            mode="create"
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
    </div>
  );
}
