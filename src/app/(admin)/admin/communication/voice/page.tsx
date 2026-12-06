import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ensureSeeded, sql } from "@/lib/db";
import { requireSuperAdmin } from "@/lib/auth";
import { getVoiceCertificationReport } from "@/lib/voice/certification";
import { formatPaise } from "@/lib/communications/money";
import { formatDateTime } from "@/lib/utils";
import { AdminVoiceCertificationActions } from "@/components/voice/admin-voice-certification";

export default async function AdminVoiceOpsPage() {
  await ensureSeeded();
  await requireSuperAdmin();

  const report = await getVoiceCertificationReport();
  const failedCalls = await sql<{
    id: string;
    status: string;
    failure_reason: string | null;
    provider_id: string;
    created_at: string;
  }>(
    `select id, status, failure_reason, provider_id, created_at
     from voice_calls where status = 'FAILED'
     order by created_at desc limit 20`,
  );

  return (
    <div className="space-y-6 animate-rise">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl">Voice operations & certification</h1>
          <p className="text-[var(--muted-foreground)]">
            Honest release classification. Mock tests never show Live Certified.
          </p>
        </div>
        <AdminVoiceCertificationActions />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            Overall status
            <Badge variant="outline">{report.overall}</Badge>
            {report.green_live_certified ? (
              <Badge>Live Certified</Badge>
            ) : (
              <Badge variant="outline">Not live-certified</Badge>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 text-sm">
          {report.statuses.map((s) => (
            <div key={s.key} className="rounded border border-[var(--border)] p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium">{s.key}</span>
                <Badge variant={s.active ? "default" : "outline"}>
                  {s.active ? "yes" : "no"}
                </Badge>
              </div>
              <p className="mt-1 text-[var(--muted-foreground)]">{s.note}</p>
            </div>
          ))}
        </CardContent>
      </Card>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ["Mode", report.runtime.mode],
          ["Staging dial auth", String(report.runtime.staging_call_authorized)],
          ["Live dial auth", String(report.runtime.live_authorized)],
          ["Wallet dry-run", String(report.runtime.certification_dry_run)],
          ["Config ready", String(report.readiness.configuration)],
          ["Provider connectivity evidence", String(report.readiness.provider_connectivity)],
          ["Webhook sig seen", String(report.readiness.webhook_verification)],
          ["Failed calls (7d)", report.readiness.failed_calls_7d],
        ].map(([label, value]) => (
          <Card key={String(label)}>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm text-[var(--muted-foreground)]">{label}</CardTitle>
            </CardHeader>
            <CardContent className="text-lg font-semibold break-all">{value}</CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Compliance readiness</CardTitle>
        </CardHeader>
        <CardContent className="text-sm space-y-1">
          <p>DND enforcement: {report.runtime.dnd_enforcement}</p>
          <p>Ready: {String(report.readiness.compliance.ready)}</p>
          <p className="text-[var(--muted-foreground)]">{report.readiness.compliance.note}</p>
          {report.readiness.compliance.blocks_production ? (
            <p className="text-amber-700">Blocks PRODUCTION_READY until registry/process approved.</p>
          ) : null}
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Last webhook / staging call</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <p>
              Webhook:{" "}
              {report.readiness.last_webhook
                ? `${report.readiness.last_webhook.provider_id} · sig=${report.readiness.last_webhook.signature_valid} · ${formatDateTime(report.readiness.last_webhook.created_at)}`
                : "none"}
            </p>
            <p>
              Non-mock call:{" "}
              {report.readiness.last_successful_staging_call
                ? `${report.readiness.last_successful_staging_call.provider_id} · ${report.readiness.last_successful_staging_call.status} · ${formatDateTime(report.readiness.last_successful_staging_call.created_at)}`
                : "none (expected until authorized staging dial)"}
            </p>
            <p>
              Dispatch lease:{" "}
              {report.readiness.dispatch_lease
                ? JSON.stringify(report.readiness.dispatch_lease.last_result)
                : "none"}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Certification evidence</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm max-h-80 overflow-auto">
            {report.evidence.length === 0 ? (
              <p className="text-[var(--muted-foreground)]">No evidence rows yet.</p>
            ) : (
              report.evidence.map((e) => {
                const row = e as Record<string, unknown>;
                return (
                  <div key={String(row.evidence_key)} className="border-b border-[var(--border)] py-2">
                    <div className="flex justify-between gap-2">
                      <span className="font-medium">{String(row.title)}</span>
                      <Badge variant="outline">{String(row.status)}</Badge>
                    </div>
                    <p className="text-[var(--muted-foreground)]">
                      {String(row.evidence_key)} · simulated={String(row.simulated)} ·{" "}
                      {formatDateTime(String(row.created_at))}
                    </p>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Failed calls</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          {failedCalls.length === 0 ? (
            <p className="text-[var(--muted-foreground)]">None</p>
          ) : (
            failedCalls.map((c) => (
              <div key={c.id} className="flex justify-between gap-2 border-b border-[var(--border)] py-2">
                <span>
                  {c.provider_id} · {c.failure_reason || "—"}
                </span>
                <span className="text-[var(--muted-foreground)]">{formatDateTime(c.created_at)}</span>
              </div>
            ))
          )}
          <p className="text-xs text-[var(--muted-foreground)]">
            Wallet reconciliation uses voice_usage_records (once per call). Dry-run mode skips
            deductions: {String(report.readiness.wallet_dry_run)}. Cost display only when charged:{" "}
            {formatPaise(0)}.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
