import Link from "next/link";
import { QuotationForm } from "@/components/forms/quotation-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
    <div className="space-y-4 animate-rise">
      <div>
        <Link href="/portal/quotations" className="text-sm text-[var(--muted-foreground)] hover:underline">
          ← Quotations
        </Link>
        <h1 className="mt-2 text-2xl font-semibold leading-8 tracking-tight text-foreground">New quotation</h1>
        <p className="text-sm text-[var(--muted-foreground)]">
          Pick an inventory property, choose a standard template, then send on WhatsApp or
          download Excel / Word after saving.
        </p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle className="font-display">Quotation builder</CardTitle>
        </CardHeader>
        <CardContent>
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
        </CardContent>
      </Card>
    </div>
  );
}
