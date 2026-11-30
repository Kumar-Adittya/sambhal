import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ListFilters, ListPagination } from "@/components/portal/list-toolbar";
import { matchesQuery, paginate, parsePage, spGet } from "@/lib/list-query";
import { getCallbacks } from "@/lib/queries";
import { getDealerContext } from "@/lib/session";
import { formatDateTime } from "@/lib/utils";
import { CallbackComplete } from "./callback-actions";

export default async function CallbacksPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const q = spGet(sp, "q");
  const status = spGet(sp, "status", "all");
  const { page, pageSize } = parsePage(sp);
  const { account } = await getDealerContext();
  const callbacks = await getCallbacks(account.id);

  const filtered = callbacks.filter((c) => {
    if (status !== "all" && c.status !== status) return false;
    return matchesQuery([c.customer_name, c.phone, c.query, c.notes], q);
  });
  const pageData = paginate(filtered, page, pageSize);
  const pending = filtered.filter((c) => c.status === "pending").length;

  return (
    <div className="space-y-5 animate-rise">
      <div>
        <h1 className="text-2xl font-semibold leading-8 tracking-tight text-foreground">Callbacks</h1>
        <p className="text-sm text-[var(--muted-foreground)]">
          {pending} pending · {filtered.length} matching
        </p>
      </div>

      <ListFilters
        action="/portal/callbacks"
        searchParams={sp}
        searchPlaceholder="Search customer, phone, query"
        filters={[
          {
            name: "status",
            label: "Status",
            options: [
              { value: "all", label: "All statuses" },
              { value: "pending", label: "Pending" },
              { value: "completed", label: "Completed" },
              { value: "cancelled", label: "Cancelled" },
            ],
          },
        ]}
      />

      <Card>
        <CardHeader>
          <CardTitle className="font-display">Callback list</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Customer</th>
                  <th>Phone</th>
                  <th>Preferred</th>
                  <th>Query</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {pageData.rows.map((c) => (
                  <tr key={c.id}>
                    <td className="font-medium">{c.customer_name}</td>
                    <td>{c.phone}</td>
                    <td>{c.preferred_at ? formatDateTime(c.preferred_at) : "ASAP"}</td>
                    <td className="max-w-xs truncate">{c.query || "—"}</td>
                    <td>
                      <Badge tone={c.status === "pending" ? "warning" : "success"}>
                        {c.status}
                      </Badge>
                    </td>
                    <td>{c.status === "pending" ? <CallbackComplete id={c.id} /> : null}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ListPagination
            pathname="/portal/callbacks"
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
