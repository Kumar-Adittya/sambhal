import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ListFilters, ListPagination } from "@/components/portal/list-toolbar";
import { matchesQuery, paginate, parsePage, spGet } from "@/lib/list-query";
import { getVisits } from "@/lib/queries";
import { getDealerContext } from "@/lib/session";
import { formatDateTime } from "@/lib/utils";
import { VisitActions } from "./visit-actions";

export default async function VisitsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const q = spGet(sp, "q");
  const status = spGet(sp, "status", "all");
  const { page, pageSize } = parsePage(sp);
  const { account } = await getDealerContext();
  const visits = await getVisits(account.id);

  const filtered = visits.filter((v) => {
    if (status !== "all" && v.status !== status) return false;
    return matchesQuery([v.customer_name, v.customer_phone, v.listing_title, v.outcome], q);
  });
  const upcoming = filtered.filter((v) => v.status === "scheduled").slice(0, 8);
  const pageData = paginate(filtered, page, pageSize);

  return (
    <div className="space-y-5 animate-rise">
      <div>
        <h1 className="font-display text-3xl text-[var(--brand)]">Site visits</h1>
        <p className="text-sm text-[var(--muted)]">
          {filtered.length} of {visits.length} visits
        </p>
      </div>

      <ListFilters
        action="/portal/visits"
        searchParams={sp}
        searchPlaceholder="Search customer, phone, property"
        filters={[
          {
            name: "status",
            label: "Status",
            options: [
              { value: "all", label: "All statuses" },
              { value: "scheduled", label: "Scheduled" },
              { value: "completed", label: "Completed" },
              { value: "cancelled", label: "Cancelled" },
              { value: "no_show", label: "No show" },
            ],
          },
        ]}
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="font-display">Calendar / upcoming</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {upcoming.length === 0 ? (
              <p className="text-sm text-[var(--muted)]">No upcoming visits in this filter.</p>
            ) : (
              upcoming.map((v) => (
                <div key={v.id} className="rounded-lg border border-[var(--line)] p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-medium">{v.customer_name}</p>
                      <p className="text-xs text-[var(--muted)]">
                        {formatDateTime(v.scheduled_at)} · {v.listing_title || "General visit"}
                      </p>
                      <p className="text-xs text-[var(--muted)]">{v.customer_phone}</p>
                    </div>
                    <Badge tone="brand">{v.status}</Badge>
                  </div>
                  <div className="mt-2">
                    <VisitActions id={v.id} />
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="font-display">Visit list</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>When</th>
                    <th>Customer</th>
                    <th>Property</th>
                    <th>Status</th>
                    <th>Outcome</th>
                  </tr>
                </thead>
                <tbody>
                  {pageData.rows.map((v) => (
                    <tr key={v.id}>
                      <td>{formatDateTime(v.scheduled_at)}</td>
                      <td>{v.customer_name}</td>
                      <td>{v.listing_title || "—"}</td>
                      <td>
                        <Badge>{v.status}</Badge>
                      </td>
                      <td>{v.outcome || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ListPagination
              pathname="/portal/visits"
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
    </div>
  );
}
