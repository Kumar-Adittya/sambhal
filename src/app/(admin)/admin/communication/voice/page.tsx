import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ensureSeeded, sql } from "@/lib/db";
import { requireSuperAdmin } from "@/lib/auth";
import { getVoiceCertificationReport } from "@/lib/voice/certification";
import { formatDateTime } from "@/lib/utils";
import { AdminVoiceCertificationActions } from "@/components/voice/admin-voice-certification";

export default async function AdminVoiceOpsPage() {
  await ensureSeeded();
  await requireSuperAdmin();

  const report = await getVoiceCertificationReport();
  const failedCalls = await sql<{
    id: string;
    failure_reason: string | null;
    provider_id: string;
    created_at: string;
  }>(
    `select id, failure_reason, provider_id, created_at
     from voice_calls where status = 'FAILED'
     order by created_at desc limit 20`,
  );

  const phase2Flags = [
    ["Configuration Ready", report.phase2.configuration_ready],
    ["Provider Health Verified", report.phase2.provider_health_verified],
    ["Webhook Verified", report.phase2.webhook_verified],
    ["Compliance Ready", report.phase2.compliance_ready],
    ["Staging Live Verified", report.phase2.staging_live_verified],
    ["Production Ready", report.phase2.production_ready],
  ] as const;

  return (
    <div className="space-y-6 animate-rise">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl">Voice operations & certification</h1>
          <p className="text-[var(--muted-foreground)]">
            Phase 2: connectivity + signed webhooks. Health alone never sets Staging Live or
            Production Ready.
          </p>
        </div>
        <AdminVoiceCertificationActions />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex flex-wrap items-center gap-2">
            Overall
            <Badge variant="outline">{report.overall}</Badge>
            <Badge variant="outline">Not live-certified</Badge>
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {phase2Flags.map(([label, ready]) => (
            <div key={label} className="rounded border border-[var(--border)] p-3 text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium">{label}</span>
                <Badge variant={ready ? "default" : "outline"}>{ready ? "yes" : "no"}</Badge>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Phase 2 config audit</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <p>
            Ready: {String(report.phase2.config_audit.ready)} · Mode:{" "}
            {report.phase2.config_audit.providerMode ?? "unset"} · Silently mock:{" "}
            {String(report.phase2.config_audit.silently_mock)}
          </p>
          <p>
            PSTN blocked: {String(report.phase2.phase2_pstn_blocked)} · Dry-run wallet:{" "}
            {String(report.phase2.wallet_dry_run)}
          </p>
          {report.phase2.config_audit.issues.length === 0 ? (
            <p className="text-[var(--muted-foreground)]">No config issues.</p>
          ) : (
            <ul className="list-disc pl-5">
              {report.phase2.config_audit.issues.map((i) => (
                <li key={`${i.key}-${i.kind}`}>
                  <code>{i.key}</code> — {i.kind}: {i.detail}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Webhook / health evidence</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <p>
              Last webhook:{" "}
              {report.readiness.last_webhook
                ? `${report.readiness.last_webhook.provider_id} · sig=${report.readiness.last_webhook.signature_valid} · ${formatDateTime(report.readiness.last_webhook.created_at)}`
                : "none"}
            </p>
            <p>
              Last signed Exotel webhook:{" "}
              {report.readiness.last_signed_exotel_webhook
                ? formatDateTime(report.readiness.last_signed_exotel_webhook.created_at)
                : "none (configure Exotel callback; no fabricated events)"}
            </p>
            <p>
              Non-mock call:{" "}
              {report.readiness.last_successful_staging_call
                ? formatDateTime(report.readiness.last_successful_staging_call.created_at)
                : "none (expected in Phase 2)"}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Evidence ledger</CardTitle>
          </CardHeader>
          <CardContent className="max-h-80 space-y-2 overflow-auto text-sm">
            {report.evidence.length === 0 ? (
              <p className="text-[var(--muted-foreground)]">No evidence yet.</p>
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
                      {String(row.evidence_key)} · sim={String(row.simulated)} ·{" "}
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
          <CardTitle>Failed calls (7d context)</CardTitle>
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
        </CardContent>
      </Card>
    </div>
  );
}
