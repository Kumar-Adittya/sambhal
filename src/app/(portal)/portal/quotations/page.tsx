import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Plus } from "lucide-react";
import { PageHeader } from "@/components/portal/page-header";
import {
  QUOTATION_STATUS_ORDER,
  QUOTATION_TEMPLATE_GUIDE,
  quotationStatus,
} from "@/components/quotations/template-guide";
import { ListFilters, ListPagination } from "@/components/portal/list-toolbar";
import { ViewLink } from "@/components/portal/view-link";
import { matchesQuery, paginate, parsePage, spGet } from "@/lib/list-query";
import { getQuotations } from "@/lib/queries";
import { getDealerContext } from "@/lib/session";
import { formatDate, formatInr } from "@/lib/utils";

export default async function QuotationsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const q = spGet(sp, "q");
  const status = spGet(sp, "status", "all");
  const template = spGet(sp, "template", "all");
  const { page, pageSize } = parsePage(sp);
  const { account } = await getDealerContext();
  const quotations = await getQuotations(account.id);

  const filtered = quotations.filter((item) => {
    if (status !== "all" && item.status !== status) return false;
    if (template !== "all" && item.template_id !== template) return false;
    return matchesQuery(
      [item.quotation_number, item.template_id, item.recipient_name, item.recipient_whatsapp],
      q,
    );
  });
  const pageData = paginate(filtered, page, pageSize);
  const templates = Array.from(new Set(quotations.map((item) => item.template_id))).sort();

  return (
    <div className="space-y-5 animate-rise">
      <PageHeader
        title="Quotations"
        description={`${filtered.length} of ${quotations.length} quotations. Price quotes you've shared with buyers.`}
        actions={
          <Button asChild>
            <Link href="/portal/quotations/new">
              <Plus /> New quotation
            </Link>
          </Button>
        }
      />

      <ListFilters
        action="/portal/quotations"
        searchParams={sp}
        searchPlaceholder="Search number, WhatsApp, recipient"
        filters={[
          {
            name: "status",
            label: "Status",
            options: [
              { value: "all", label: "All statuses" },
              ...QUOTATION_STATUS_ORDER.map((s) => ({ value: s, label: quotationStatus(s).label })),
            ],
          },
          {
            name: "template",
            label: "Template",
            options: [
              { value: "all", label: "All templates" },
              ...templates.map((t) => ({
                value: t,
                label: QUOTATION_TEMPLATE_GUIDE[t]?.short || t.replaceAll("_", " "),
              })),
            ],
          },
        ]}
      />

      <Card>
        <CardHeader>
          <CardTitle className="font-display">All quotations</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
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
                {pageData.rows.map((item) => (
                  <tr key={item.id}>
                    <td className="font-mono text-xs">{item.quotation_number}</td>
                    <td>{QUOTATION_TEMPLATE_GUIDE[item.template_id]?.short || item.template_id.replaceAll("_", " ")}</td>
                    <td className="font-mono text-xs">{item.recipient_whatsapp || "—"}</td>
                    <td className="tabular-nums">{formatInr(Number(item.total))}</td>
                    <td>
                      <Badge tone={quotationStatus(item.status).tone}>{quotationStatus(item.status).label}</Badge>
                    </td>
                    <td>{formatDate(item.validity_date)}</td>
                    <td>
                      <ViewLink
                        href={`/portal/quotations/${item.id}`}
                        label={`View ${item.quotation_number}`}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ListPagination
            pathname="/portal/quotations"
            searchParams={sp}
            page={pageData.page}
            totalPages={pageData.totalPages}
            total={pageData.total}
            from={pageData.from}
            to={pageData.to}
          />
        </CardContent>
      </Card>
    </div>
  );
}
