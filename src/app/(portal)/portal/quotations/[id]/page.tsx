import Link from "next/link";
import { notFound } from "next/navigation";
import { QuotationForm } from "@/components/forms/quotation-form";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ensureSeeded, sql } from "@/lib/db";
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
  const { account } = await getDealerContext();
  const quotation = await getQuotation(account.id, id);
  if (!quotation) notFound();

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
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h1 className="font-display text-3xl text-[var(--brand)]">
            {quotation.quotation_number}
          </h1>
          <Badge>{quotation.status}</Badge>
          <span className="font-display text-xl text-[var(--brand)]">
            {formatInr(Number(quotation.total))}
          </span>
        </div>
      </div>
      <Card>
        <CardHeader>
          <CardTitle className="font-display">Edit quotation</CardTitle>
        </CardHeader>
        <CardContent>
          <QuotationForm
            mode="edit"
            initial={quotation as unknown as Record<string, unknown>}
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
