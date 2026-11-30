import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ListFilters, ListPagination } from "@/components/portal/list-toolbar";
import { VisitsCalendar } from "@/components/visits/visits-calendar";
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
  const date = spGet(sp, "date");
  const { page, pageSize } = parsePage(sp);
  const { account } = await getDealerContext();
  const visitsRaw = await getVisits(account.id);
  const visits = visitsRaw.map((v) => {
    const raw = v.scheduled_at as unknown;
    const scheduled_at =
      raw instanceof Date ? raw.toISOString() : String(raw ?? "");
    return { ...v, scheduled_at };
  });

  const filtered = visits.filter((v) => {
    if (status !== "all" && v.status !== status) return false;
    if (date) {
      const scheduled = String(v.scheduled_at).slice(0, 10);
      if (scheduled !== date) return false;
    }
    return matchesQuery([v.customer_name, v.customer_phone, v.listing_title, v.outcome], q);
  });
  const pageData = paginate(filtered, page, pageSize);

  return (
    <div className="space-y-5 animate-rise">
      <div>
        <h1 className="text-2xl font-semibold leading-8 tracking-tight text-foreground">Site visits</h1>
        <p className="text-sm text-[var(--muted-foreground)]">
          {filtered.length} of {visits.length} visits
          {date ? ` · ${date}` : ""}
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

      <div className="grid gap-4 lg:grid-cols-[2fr_3fr]">
        <Card className="lg:sticky lg:top-4 lg:self-start">
          <CardHeader>
            <CardTitle className="font-display">Visit calendar</CardTitle>
          </CardHeader>
          <CardContent>
            <VisitsCalendar visits={visits} selectedDate={date || undefined} searchParams={sp} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="font-display">
              Visit list{date ? ` · ${date}` : ""}
            </CardTitle>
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
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {pageData.rows.map((v) => (
                    <tr key={v.id}>
                      <td>{formatDateTime(v.scheduled_at)}</td>
                      <td>
                        <div className="font-medium">{v.customer_name}</div>
                        <div className="text-xs text-[var(--muted-foreground)]">{v.customer_phone}</div>
                      </td>
                      <td>{v.listing_title || "—"}</td>
                      <td>
                        <Badge>{v.status}</Badge>
                      </td>
                      <td>{v.outcome || "—"}</td>
                      <td>
                        {v.status === "scheduled" ? <VisitActions id={v.id} /> : null}
                      </td>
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
