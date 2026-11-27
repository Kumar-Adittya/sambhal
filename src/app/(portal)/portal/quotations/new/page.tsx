import Link from "next/link";
import { QuotationForm } from "@/components/forms/quotation-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ensureSeeded, sql } from "@/lib/db";
import { getLeads, getListings } from "@/lib/queries";
import { getDealerContext } from "@/lib/session";

export default async function NewQuotationPage() {
  await ensureSeeded();
  const { account } = await getDealerContext();
  const [leads, listings, templates] = await Promise.all([
    getLeads(account.id),
    getListings(account.id),
    sql<{ id: string; name: string }>(`select id, name from quotation_templates order by id`),
  ]);

  return (
    <div className="space-y-4 animate-rise">
      <div>
        <Link href="/portal/quotations" className="text-sm text-[var(--muted)] hover:underline">
          ← Quotations
        </Link>
        <h1 className="mt-2 font-display text-3xl text-[var(--brand)]">New quotation</h1>
      </div>
      <Card>
        <CardHeader>
          <CardTitle className="font-display">Create quotation</CardTitle>
        </CardHeader>
        <CardContent>
          <QuotationForm
            mode="create"
            leads={leads.map((l) => ({ id: l.id, label: `${l.name} · ${l.mobile}` }))}
            listings={listings.map((l) => ({
              id: l.id,
              label: `${l.property_code} · ${l.title}`,
              price: Number(l.price),
            }))}
            templates={templates}
          />
        </CardContent>
      </Card>
    </div>
  );
}
