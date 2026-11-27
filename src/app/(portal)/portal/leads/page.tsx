import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ListFilters, ListPagination } from "@/components/portal/list-toolbar";
import { matchesQuery, paginate, parsePage, spGet } from "@/lib/list-query";
import { getLeads } from "@/lib/queries";
import { getDealerContext } from "@/lib/session";
import { formatDateTime, formatInr } from "@/lib/utils";

export default async function LeadsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const status = spGet(sp, "status", "all");
  const score = spGet(sp, "score", "all");
  const source = spGet(sp, "source", "all");
  const q = spGet(sp, "q");
  const { page, pageSize } = parsePage(sp);
  const { account } = await getDealerContext();
  const leads = await getLeads(account.id, {
    status: status !== "all" ? status : undefined,
    score: score !== "all" ? score : undefined,
    q: q || undefined,
  });

  const filtered = leads.filter((l) => {
    if (source !== "all" && l.source !== source) return false;
    return matchesQuery([l.name, l.mobile, l.preferred_location, l.email], q);
  });
  const pageData = paginate(filtered, page, pageSize);
  const sources = Array.from(new Set(leads.map((l) => l.source).filter(Boolean))).sort();

  return (
    <div className="space-y-5 animate-rise">
      <div>
        <h1 className="font-display text-3xl text-[var(--brand)]">Leads CRM</h1>
        <p className="text-sm text-[var(--muted)]">
          {filtered.length} of {leads.length} leads in pipeline
        </p>
      </div>

      <ListFilters
        action="/portal/leads"
        searchParams={sp}
        searchPlaceholder="Search name, mobile, locality"
        filters={[
          {
            name: "status",
            label: "Status",
            options: [
              { value: "all", label: "All statuses" },
              { value: "new", label: "New" },
              { value: "contacted", label: "Contacted" },
              { value: "interested", label: "Interested" },
              { value: "qualified", label: "Qualified" },
              { value: "site_visit_scheduled", label: "Site visit scheduled" },
              { value: "negotiation", label: "Negotiation" },
              { value: "quotation_sent", label: "Quotation sent" },
              { value: "converted", label: "Converted" },
              { value: "lost", label: "Lost" },
            ],
          },
          {
            name: "score",
            label: "Score",
            options: [
              { value: "all", label: "All scores" },
              { value: "hot", label: "Hot" },
              { value: "warm", label: "Warm" },
              { value: "cold", label: "Cold" },
            ],
          },
          {
            name: "source",
            label: "Source",
            options: [
              { value: "all", label: "All sources" },
              ...sources.map((s) => ({ value: s, label: s })),
            ],
          },
        ]}
      />

      <Card>
        <CardHeader>
          <CardTitle className="font-display">Pipeline</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Lead</th>
                  <th>Score</th>
                  <th>Status</th>
                  <th>Budget</th>
                  <th>Source</th>
                  <th>Created</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {pageData.rows.map((l) => (
                  <tr key={l.id}>
                    <td>
                      <div className="font-medium">{l.name}</div>
                      <div className="text-xs text-[var(--muted)]">{l.mobile}</div>
                    </td>
                    <td>
                      <Badge tone={l.score_label}>
                        {l.score_label} · {l.score}
                      </Badge>
                    </td>
                    <td className="capitalize">{l.status.replaceAll("_", " ")}</td>
                    <td>{l.budget_max ? formatInr(Number(l.budget_max)) : "—"}</td>
                    <td>{l.source}</td>
                    <td>{formatDateTime(l.created_at)}</td>
                    <td>
                      <Button asChild size="sm" variant="ghost">
                        <Link href={`/portal/leads/${l.id}`}>Open</Link>
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ListPagination
            pathname="/portal/leads"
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
