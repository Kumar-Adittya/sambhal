import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { listWaConnections } from "@/lib/whatsapp/gateway";

/** Phase 11 — multi-connection listing (no secrets). */
export async function WaConnectionsPanel({ accountId }: { accountId: string }) {
  const connections = await listWaConnections(accountId);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Connections & phone lines</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <p className="text-[var(--muted-foreground)]">
          Resolved through the multi-connection gateway. Credentials are never shown. Use Super
          Admin for suspend/unsuspend; reconnect from Connect with Meta when reauthorization is
          required.
        </p>
        {connections.length === 0 ? (
          <p className="text-[var(--muted-foreground)]">No connections yet.</p>
        ) : (
          <ul className="space-y-3">
            {connections.map((c, idx) => (
              <li
                key={c.id || `legacy-${idx}`}
                className="rounded border border-[var(--border)] p-3"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">
                    {c.display_number || c.phone_number_id || "Phone not set"}
                  </span>
                  {c.is_default ? <Badge tone="outline">Default</Badge> : null}
                  <Badge
                    tone={
                      c.connection_status === "connected"
                        ? "success"
                        : c.suspended_by_admin || c.reauth_required
                          ? "danger"
                          : "outline"
                    }
                  >
                    {c.suspended_by_admin
                      ? "suspended"
                      : c.reauth_required
                        ? "reauth required"
                        : c.connection_status}
                  </Badge>
                  <Badge tone="outline">{c.mode}</Badge>
                </div>
                <p className="mt-1 text-xs text-[var(--muted-foreground)]">
                  WABA: {c.waba_id || "—"} · Phone ID: {c.phone_number_id || "—"} · Source:{" "}
                  {c.source}
                </p>
              </li>
            ))}
          </ul>
        )}
        <p className="text-xs text-[var(--muted-foreground)]">
          Adding another live number requires Meta Embedded Signup / ops support. The control is
          available when your plan and Meta app support multi-WABA onboarding.
        </p>
      </CardContent>
    </Card>
  );
}
