import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { getWhatsAppAdminHealthReport } from "@/lib/whatsapp/staging-readiness";
import { formatDate } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function AdminWhatsAppHealthPage() {
  const report = await getWhatsAppAdminHealthReport();

  return (
    <div className="space-y-6 animate-rise">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl text-[var(--foreground)]">WhatsApp health</h1>
          <p className="text-[var(--muted-foreground)]">
            Staging infrastructure readiness — no secret values shown. Live READY only when
            platform + tenant gates pass.
          </p>
        </div>
        <Link href="/admin" className="text-sm text-[var(--primary)] underline">
          ← Super admin
        </Link>
      </div>

      <div className="kpi-grid">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-[var(--muted-foreground)]">Live ready</p>
            <p className="mt-2 font-display text-2xl">{report.live_ready ? "Yes" : "No"}</p>
            <Badge tone={report.live_ready ? "success" : "warning"} className="mt-2">
              {report.staging_certification}
            </Badge>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-[var(--muted-foreground)]">Provider mode</p>
            <p className="mt-2 font-display text-2xl">{report.platform.provider_mode}</p>
            <p className="mt-1 text-xs text-[var(--muted-foreground)]">
              Vercel {report.platform.vercel_env || "—"} · Node {report.platform.node_env || "—"}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-[var(--muted-foreground)]">Webhook</p>
            <p className="mt-2 text-sm font-medium">{report.webhook.path}</p>
            <p className="mt-1 text-xs text-[var(--muted-foreground)]">
              Signature {report.webhook.signature_enforced ? "enforced" : "not enforced"} · Verify
              token {report.webhook.verify_token_configured ? "set" : "missing"}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-[var(--muted-foreground)]">Tenants with WA</p>
            <p className="mt-2 font-display text-2xl">{report.summary.total_accounts_with_wa}</p>
            <p className="mt-1 text-xs text-[var(--muted-foreground)]">
              Live mode {report.summary.live_mode_accounts} · Connected{" "}
              {report.summary.connected_accounts} · Overall ready{" "}
              {report.summary.overall_live_ready_accounts}
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Platform configuration</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {!report.platform.platform_live_ready ? (
            <p className="text-sm text-amber-700 dark:text-amber-400">
              Platform blockers (set in staging secrets — values never shown here):
            </p>
          ) : (
            <p className="text-sm text-emerald-700">Platform mandatory env looks complete.</p>
          )}
          <ul className="space-y-1 text-sm">
            {report.platform.checks.map((c) => (
              <li key={c.name} className="flex flex-wrap gap-2 border-b border-[var(--border)] py-2">
                <span className="font-mono text-xs">{c.name}</span>
                <Badge tone={c.present && c.strong ? "success" : c.required_for_live ? "warning" : "default"}>
                  {!c.present ? "missing" : c.strong ? "ok" : "weak"}
                </Badge>
                {c.required_for_live ? (
                  <span className="text-xs text-[var(--muted-foreground)]">required for live</span>
                ) : (
                  <span className="text-xs text-[var(--muted-foreground)]">optional</span>
                )}
                <span className="w-full text-xs text-[var(--muted-foreground)]">{c.note}</span>
              </li>
            ))}
          </ul>
          {report.platform.blockers.length > 0 ? (
            <div className="rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
              <p className="font-medium">Blockers</p>
              <ul className="mt-1 list-disc pl-5">
                {report.platform.blockers.map((b) => (
                  <li key={b}>{b}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Dealer connections</CardTitle>
        </CardHeader>
        <CardContent>
          {report.tenants.length === 0 ? (
            <p className="text-sm text-[var(--muted-foreground)]">No WhatsApp rows yet.</p>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Tenant</th>
                    <th>Mode</th>
                    <th>Connection</th>
                    <th>WABA / Phone</th>
                    <th>Templates</th>
                    <th>Last inbound</th>
                    <th>Last outbound (live id)</th>
                    <th>Ready</th>
                  </tr>
                </thead>
                <tbody>
                  {report.tenants.map((t) => (
                    <tr key={t.account_id}>
                      <td>
                        <p className="font-medium">{t.slug}</p>
                        {t.is_demo ? (
                          <p className="text-xs text-[var(--muted-foreground)]">demo</p>
                        ) : null}
                        {t.last_wa_error ? (
                          <p className="text-xs text-red-600">{t.last_wa_error}</p>
                        ) : null}
                      </td>
                      <td>{t.mode}</td>
                      <td>
                        <Badge
                          tone={t.connection_status === "connected" ? "success" : "warning"}
                        >
                          {t.connection_status}
                        </Badge>
                        <p className="mt-1 text-[10px] text-[var(--muted-foreground)]">
                          Test{" "}
                          {t.last_connection_test_ok == null
                            ? "—"
                            : t.last_connection_test_ok
                              ? "OK"
                              : "fail"}
                          {t.last_connection_test_at
                            ? ` · ${formatDate(t.last_connection_test_at)}`
                            : ""}
                        </p>
                      </td>
                      <td className="text-xs">
                        WABA {t.waba_configured ? "set" : "—"}
                        <br />
                        Phone {t.phone_number_configured ? "set" : "—"}
                        <br />
                        Token {t.access_token_configured ? "set" : "—"}
                        {t.token_encryption_ok === false ? " (decrypt fail)" : ""}
                      </td>
                      <td className="text-xs">
                        {t.templates_synced_at ? formatDate(t.templates_synced_at) : "never"}
                      </td>
                      <td className="text-xs">
                        {t.last_inbound_at ? formatDate(t.last_inbound_at) : "—"}
                      </td>
                      <td className="text-xs">
                        {t.last_outbound_live_at ? formatDate(t.last_outbound_live_at) : "—"}
                      </td>
                      <td>
                        <Badge tone={t.overall_live_ready ? "success" : "warning"}>
                          {t.overall_live_ready ? "live ready" : "not ready"}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <p className="text-xs text-[var(--muted-foreground)]">
        Generated {report.generated_at}. This page does not prove Meta send/receive — see{" "}
        <code>docs/whatsapp/META_LIVE_STAGING_REPORT.md</code>. Demo mode remains available without
        these secrets.
      </p>
    </div>
  );
}
