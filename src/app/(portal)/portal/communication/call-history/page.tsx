import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { getDealerContext } from "@/lib/session";
import { canUseFeature } from "@/lib/billing/tenant-entitlements";
import { listCallHistory } from "@/lib/voice/agent-queue";
import { formatDateTime } from "@/lib/utils";
import { formatPaise } from "@/lib/communications/money";

export default async function CallHistoryPage() {
  const { account } = await getDealerContext();
  const gate = await canUseFeature(account.id, "call_campaigns");
  if (!gate.allowed) {
    return (
      <div className="space-y-4">
        <h1 className="font-display text-3xl">Call History</h1>
        <p className="text-[var(--muted-foreground)]">call_campaigns entitlement required.</p>
      </div>
    );
  }

  const history = await listCallHistory(account.id, { limit: 100 });

  return (
    <div className="space-y-4 animate-rise">
      <div>
        <h1 className="font-display text-3xl">Call History</h1>
        <p className="text-[var(--muted-foreground)]">
          Provider-normalized call records for this tenant.
        </p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Recent calls</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {history.length === 0 ? (
            <p className="text-sm text-[var(--muted-foreground)]">No calls yet.</p>
          ) : (
            history.map((row) => {
              const c = row as Record<string, unknown>;
              return (
                <div
                  key={String(c.id)}
                  className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] py-2 text-sm"
                >
                  <div>
                    <p className="font-medium">
                      {String(c.campaign_name || "Ad-hoc")} · {String(c.to_masked)}
                    </p>
                    <p className="text-[var(--muted-foreground)]">
                      {formatDateTime(String(c.created_at))} · {String(c.direction)} ·{" "}
                      {Number(c.duration_seconds || 0)}s · {formatPaise(Number(c.cost_paise || 0))}
                      {c.disposition ? ` · ${String(c.disposition)}` : ""}
                    </p>
                  </div>
                  <Badge variant="outline">{String(c.status)}</Badge>
                </div>
              );
            })
          )}
        </CardContent>
      </Card>
    </div>
  );
}
