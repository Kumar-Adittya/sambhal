import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getVisits } from "@/lib/queries";
import { getDealerContext } from "@/lib/session";
import { formatDateTime } from "@/lib/utils";
import { VisitActions } from "./visit-actions";

export default async function VisitsPage() {
  const { account } = await getDealerContext();
  const visits = await getVisits(account.id);
  const upcoming = visits.filter((v) => v.status === "scheduled");
  const past = visits.filter((v) => v.status !== "scheduled");

  return (
    <div className="space-y-5 animate-rise">
      <div>
        <h1 className="font-display text-3xl text-[var(--brand)]">Site visits</h1>
        <p className="text-sm text-[var(--muted)]">
          {upcoming.length} scheduled · {past.length} completed/other
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="font-display">Calendar / upcoming</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {upcoming.length === 0 ? (
              <p className="text-sm text-[var(--muted)]">No upcoming visits.</p>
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
          <CardContent>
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
                  {visits.map((v) => (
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
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
