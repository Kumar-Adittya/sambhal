import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { requireSuperAdmin } from "@/lib/auth";
import { voiceLiveAuthorized, voiceProviderMode } from "@/lib/voice/env";
import { formatPaise } from "@/lib/communications/money";
import { formatDateTime } from "@/lib/utils";

export default async function AdminVoiceOpsPage() {
  await ensureSeeded();
  await requireSuperAdmin();

  const [campaigns, failedCalls, webhooks, usage, lease] = await Promise.all([
    sqlOne<{ total: number; running: number; failed: number; paused: number }>(
      `select count(*)::int as total,
              count(*) filter (where status = 'RUNNING')::int as running,
              count(*) filter (where status = 'FAILED')::int as failed,
              count(*) filter (where status = 'PAUSED')::int as paused
       from voice_campaigns`,
    ),
    sql<{
      id: string;
      account_id: string;
      status: string;
      failure_reason: string | null;
      provider_id: string;
      created_at: string;
    }>(
      `select id, account_id, status, failure_reason, provider_id, created_at
       from voice_calls where status = 'FAILED'
       order by created_at desc limit 30`,
    ),
    sql<{
      provider_id: string;
      signature_valid: boolean;
      processed: boolean;
      error: string | null;
      created_at: string;
    }>(
      `select provider_id, signature_valid, processed, error, created_at
       from voice_webhook_events order by created_at desc limit 30`,
    ),
    sqlOne<{ total_paise: number; rows: number }>(
      `select coalesce(sum(total_paise),0)::bigint as total_paise, count(*)::int as rows
       from voice_usage_records`,
    ),
    sqlOne<{ holder_id: string; expires_at: string; last_result: unknown }>(
      `select holder_id, expires_at, last_result from worker_leases where lease_name = 'voice_dispatch'`,
    ),
  ]);

  return (
    <div className="space-y-6 animate-rise">
      <div>
        <h1 className="font-display text-3xl">Voice operations</h1>
        <p className="text-[var(--muted-foreground)]">
          Provider health, queue, failed calls, webhooks, usage. Mode: {voiceProviderMode()} · Live
          authorized: {String(voiceLiveAuthorized())}
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ["Campaigns", campaigns?.total ?? 0],
          ["Running", campaigns?.running ?? 0],
          ["Failed campaigns", campaigns?.failed ?? 0],
          ["Usage rows", usage?.rows ?? 0],
          ["Usage total", formatPaise(Number(usage?.total_paise || 0))],
          ["Paused", campaigns?.paused ?? 0],
        ].map(([label, value]) => (
          <Card key={String(label)}>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm text-[var(--muted-foreground)]">{label}</CardTitle>
            </CardHeader>
            <CardContent className="text-xl font-semibold">{value}</CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Dispatch queue</CardTitle>
        </CardHeader>
        <CardContent className="text-sm">
          {lease ? (
            <p>
              Holder {lease.holder_id} · expires {formatDateTime(lease.expires_at)} ·{" "}
              <code className="text-xs">{JSON.stringify(lease.last_result)}</code>
            </p>
          ) : (
            <p className="text-[var(--muted-foreground)]">No voice_dispatch lease yet.</p>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Failed calls</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {failedCalls.length === 0 ? (
              <p className="text-[var(--muted-foreground)]">None</p>
            ) : (
              failedCalls.map((c) => (
                <div key={c.id} className="border-b border-[var(--border)] py-2">
                  <div className="flex justify-between gap-2">
                    <span className="truncate">{c.id}</span>
                    <Badge variant="outline">{c.provider_id}</Badge>
                  </div>
                  <p className="text-[var(--muted-foreground)]">
                    {c.failure_reason || "—"} · {formatDateTime(c.created_at)}
                  </p>
                </div>
              ))
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Webhook health</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {webhooks.length === 0 ? (
              <p className="text-[var(--muted-foreground)]">No webhook events</p>
            ) : (
              webhooks.map((w, i) => (
                <div key={`${w.provider_id}-${w.created_at}-${i}`} className="flex justify-between gap-2 border-b border-[var(--border)] py-2">
                  <span>
                    {w.provider_id} · sig {w.signature_valid ? "ok" : "bad"} ·{" "}
                    {w.processed ? "processed" : "pending"}
                  </span>
                  <span className="text-[var(--muted-foreground)]">
                    {w.error || formatDateTime(w.created_at)}
                  </span>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
