import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getQuotations } from "@/lib/queries";
import { getDealerContext } from "@/lib/session";
import { formatDate, formatInr } from "@/lib/utils";

export default async function QuotationsPage() {
  const { account } = await getDealerContext();
  const quotations = await getQuotations(account.id);

  return (
    <div className="space-y-5 animate-rise">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl text-[var(--brand)]">Quotations</h1>
          <p className="text-sm text-[var(--muted)]">{quotations.length} quotations</p>
        </div>
        <Button asChild>
          <Link href="/portal/quotations/new">New quotation</Link>
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="font-display">All quotations</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Number</th>
                  <th>Template</th>
                  <th>WhatsApp</th>
                  <th>Total</th>
                  <th>Status</th>
                  <th>Validity</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {quotations.map((q) => (
                  <tr key={q.id}>
                    <td className="font-mono text-xs">{q.quotation_number}</td>
                    <td className="capitalize">{q.template_id.replaceAll("_", " ")}</td>
                    <td className="font-mono text-xs">{q.recipient_whatsapp || "—"}</td>
                    <td>{formatInr(Number(q.total))}</td>
                    <td>
                      <Badge>{q.status}</Badge>
                    </td>
                    <td>{formatDate(q.validity_date)}</td>
                    <td>
                      <Button asChild size="sm" variant="ghost">
                        <Link href={`/portal/quotations/${q.id}`}>Open</Link>
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
