import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getCallbacks } from "@/lib/queries";
import { getDealerContext } from "@/lib/session";
import { formatDateTime } from "@/lib/utils";
import { CallbackComplete } from "./callback-actions";

export default async function CallbacksPage() {
  const { account } = await getDealerContext();
  const callbacks = await getCallbacks(account.id);
  const pending = callbacks.filter((c) => c.status === "pending");

  return (
    <div className="space-y-5 animate-rise">
      <div>
        <h1 className="font-display text-3xl text-[var(--brand)]">Callbacks</h1>
        <p className="text-sm text-[var(--muted)]">{pending.length} pending</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="font-display">Pending callbacks</CardTitle>
        </CardHeader>
        <CardContent>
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
                {callbacks.map((c) => (
                  <tr key={c.id}>
                    <td className="font-medium">{c.customer_name}</td>
                    <td>{c.phone}</td>
                    <td>{c.preferred_at ? formatDateTime(c.preferred_at) : "ASAP"}</td>
                    <td className="max-w-xs truncate">{c.query || "—"}</td>
                    <td>
                      <Badge tone={c.status === "pending" ? "warning" : "success"}>{c.status}</Badge>
                    </td>
                    <td>
                      {c.status === "pending" ? <CallbackComplete id={c.id} /> : null}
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
