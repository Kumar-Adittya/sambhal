import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ListFilters, ListPagination } from "@/components/portal/list-toolbar";
import {
  getOperationalHealth,
  lifecycleLabel,
  sweepDeadLetterJobs,
} from "@/lib/integrations/portals/production-ops";
import { getSyncMonitorSnapshot } from "@/lib/integrations/portals/sync-monitor";
import { PORTAL_CODES } from "@/lib/integrations/portals/types";
import { parsePage, spGet } from "@/lib/list-query";
import { getDealerContext } from "@/lib/session";
import { sourceLabel } from "@/lib/ui-format";
import { relativeTime } from "@/lib/ui-format";
import { SyncMonitorClient } from "./sync-monitor-client";

export default async function SyncMonitorPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const portal = spGet(sp, "portal", "all");
  const status = spGet(sp, "status", "all");
  const from = spGet(sp, "from") || undefined;
  const to = spGet(sp, "to") || undefined;
  const q = spGet(sp, "q") || undefined;
  const { page, pageSize } = parsePage(sp, 20);
  const { account, profile } = await getDealerContext();

  const snapshot = await getSyncMonitorSnapshot(account.id, {
    portal,
    status,
    from,
    to,
    q,
    page,
    pageSize,
  });
  await sweepDeadLetterJobs(account.id);
  const health = await getOperationalHealth(account.id);

  return (
    <div className="space-y-6 animate-rise">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold leading-8 tracking-tight">Sync monitor</h1>
          <p className="mt-1 text-muted-foreground">
            Connection health, publish jobs, and webhook processing for{" "}
            {profile?.business_name || account.slug}.
          </p>
        </div>
        <Button asChild variant="outline" size="sm">
          <Link href="/portal/portal-analytics">Portal analytics</Link>
        </Button>
      </div>

      <div className="kpi-grid">
        {[
          ["Pending publish jobs", snapshot.counts.pending_publish],
          ["Failed publish jobs", snapshot.counts.failed_publish],
          ["Pending webhook jobs", snapshot.counts.pending_webhook],
          ["Failed webhook jobs", snapshot.counts.failed_webhook],
        ].map(([label, value]) => (
          <Card key={String(label)}>
            <CardContent className="p-4">
              <p className="text-xs font-medium text-muted-foreground">{label}</p>
              <p className="mt-2 text-2xl font-semibold tabular">{value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Portal connection health</CardTitle>
        </CardHeader>
        <CardContent>
          {snapshot.connections.length === 0 ? (
            <p className="text-sm text-muted-foreground">No portal integrations configured.</p>
          ) : (
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {snapshot.connections.map((c) => {
                const lastWh = snapshot.last_webhooks.find((w) => w.portal_code === c.portal_code);
                return (
                  <div
                    key={c.portal_code}
                    className="rounded-lg border border-border p-3 text-sm"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-medium">{sourceLabel(c.portal_code)}</p>
                      <Badge
                        tone={
                          c.connection_status === "error"
                            ? "danger"
                            : c.mode === "demo" || c.connection_status === "partially_connected"
                              ? "warning"
                              : c.connection_status === "connected"
                                ? "success"
                                : "outline"
                        }
                      >
                        {lifecycleLabel(c.connection_status, c.mode)}
                      </Badge>
                    </div>
                    <p className="mt-2 text-xs text-muted-foreground">
                      Mode · {c.mode} · publish {c.can_publish ? "on" : "off"} · leads{" "}
                      {c.can_sync_leads ? "on" : "off"}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Last sync · {c.last_sync_at ? relativeTime(c.last_sync_at) : "Never"}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Last webhook ·{" "}
                      {lastWh
                        ? `${relativeTime(lastWh.created_at)} (${lastWh.processing_status})`
                        : "None"}
                    </p>
                    {c.last_error ? (
                      <p className="mt-2 text-xs text-destructive" title={c.last_error}>
                        {c.last_error}
                      </p>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {(health.token_expiry_alerts.length > 0 || health.dead_letters.length > 0) && (
        <div className="grid gap-3 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Token expiry alerts</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              {health.token_expiry_alerts.length === 0 ? (
                <p className="text-muted-foreground">No tokens expiring within 7 days.</p>
              ) : (
                health.token_expiry_alerts.map((t) => (
                  <p key={t.portal_code}>
                    {sourceLabel(t.portal_code)} · expires {relativeTime(t.token_expires_at)}
                  </p>
                ))
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Dead-letter jobs</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              {health.dead_letters.length === 0 ? (
                <p className="text-muted-foreground">No open dead-letter jobs.</p>
              ) : (
                health.dead_letters.map((d) => (
                  <p key={d.id} className="truncate" title={d.last_error || ""}>
                    {d.job_kind} · {sourceLabel(d.portal_code)} · {d.attempts} attempts
                    {d.last_error ? ` · ${d.last_error}` : ""}
                  </p>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}

      <ListFilters
        action="/portal/sync-monitor"
        searchParams={sp}
        searchPlaceholder="Search job id, portal, external id, error"
        filters={[
          {
            name: "portal",
            label: "Portal",
            options: [
              { value: "all", label: "Any portal" },
              ...PORTAL_CODES.map((c) => ({ value: c, label: sourceLabel(c) })),
            ],
          },
          {
            name: "status",
            label: "Status",
            options: [
              { value: "all", label: "Any status" },
              { value: "queued", label: "Queued" },
              { value: "processing", label: "Processing" },
              { value: "completed", label: "Completed" },
              { value: "failed", label: "Failed" },
              { value: "cancelled", label: "Cancelled" },
            ],
          },
        ]}
      />

      <form className="flex flex-wrap items-end gap-3 text-sm">
        <input type="hidden" name="portal" value={portal} />
        <input type="hidden" name="status" value={status} />
        {q ? <input type="hidden" name="q" value={q} /> : null}
        <label className="grid gap-1">
          <span className="text-xs text-muted-foreground">From</span>
          <input
            type="date"
            name="from"
            defaultValue={from || ""}
            className="h-10 rounded-md border border-border px-3"
          />
        </label>
        <label className="grid gap-1">
          <span className="text-xs text-muted-foreground">To</span>
          <input
            type="date"
            name="to"
            defaultValue={to || ""}
            className="h-10 rounded-md border border-border px-3"
          />
        </label>
        <Button type="submit" size="sm">
          Apply dates
        </Button>
      </form>

      <SyncMonitorClient rows={snapshot.rows} />

      <ListPagination
        pathname="/portal/sync-monitor"
        searchParams={sp}
        page={snapshot.page}
        totalPages={snapshot.totalPages}
        total={snapshot.total}
        from={snapshot.total === 0 ? 0 : (snapshot.page - 1) * snapshot.pageSize + 1}
        to={Math.min(snapshot.page * snapshot.pageSize, snapshot.total)}
      />
    </div>
  );
}
