import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { getWhatsAppAdminHealthReport } from "@/lib/whatsapp/staging-readiness";
import { formatDate } from "@/lib/utils";

export const dynamic = "force-dynamic";

function stateTone(ok: boolean) {
  return ok ? "success" : "warning";
}

export default async function AdminWhatsAppHealthPage() {
  const report = await getWhatsAppAdminHealthReport();

  return (
    <div className="space-y-6 animate-rise">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl text-[var(--foreground)]">WhatsApp health</h1>
          <p className="text-[var(--muted-foreground)]">
            Configuration Ready, Connection Verified, and Live Certified are separate. Live
            Certified never comes from config checks alone. Secrets are never shown.
          </p>
        </div>
        <div className="flex flex-wrap gap-3 text-sm">
          <Link href="/admin/communications/meta" className="text-[var(--primary)] underline">
            Meta platform
          </Link>
          <Link href="/admin" className="text-[var(--primary)] underline">
            ← Super admin
          </Link>
        </div>
      </div>

      <div className="kpi-grid">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-[var(--muted-foreground)]">
              Configuration Ready
            </p>
            <p className="mt-2 font-display text-2xl">
              {report.configuration_ready ? "Yes" : "No"}
            </p>
            <Badge tone={stateTone(report.configuration_ready)} className="mt-2">
              platform + tenant env/IDs
            </Badge>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-[var(--muted-foreground)]">
              Connection Verified
            </p>
            <p className="mt-2 font-display text-2xl">
              {report.connection_verified ? "Yes" : "No"}
            </p>
            <Badge tone={stateTone(report.connection_verified)} className="mt-2">
              Meta Graph phone lookup
            </Badge>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-[var(--muted-foreground)]">Live Certified</p>
            <p className="mt-2 font-display text-2xl">{report.live_certified ? "Yes" : "No"}</p>
            <Badge tone={stateTone(report.live_certified)} className="mt-2">
              real send + receive evidence
            </Badge>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-[var(--muted-foreground)]">Highest state</p>
            <p className="mt-2 font-display text-xl break-all">{report.certification_state}</p>
            <p className="mt-1 text-xs text-[var(--muted-foreground)]">
              Provider {report.platform.provider_mode} · Vercel{" "}
              {report.platform.vercel_env || "—"}
            </p>
          </CardContent>
        </Card>
      </div>

      {report.operator_notes.length > 0 ? (
        <div className="rounded-md border border-amber-500/40 bg-amber-500/10 p-4 text-sm">
          <p className="font-medium">Operator notes</p>
          <ul className="mt-2 list-disc pl-5 space-y-1">
            {report.operator_notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="kpi-grid">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-[var(--muted-foreground)]">Webhook</p>
            <p className="mt-2 text-sm font-medium">{report.webhook.path}</p>
            <p className="mt-1 text-xs text-[var(--muted-foreground)]">
              Status {report.webhook.status} · Signature{" "}
              {report.webhook.signature_enforced ? "enforced" : "not enforced"} · Verify token{" "}
              {report.webhook.verify_token_configured ? "set" : "missing"} · Inbound evidence{" "}
              {report.webhook.inbound_verified ? "yes" : "no"}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-[var(--muted-foreground)]">Tenants with WA</p>
            <p className="mt-2 font-display text-2xl">{report.summary.total_accounts_with_wa}</p>
            <p className="mt-1 text-xs text-[var(--muted-foreground)]">
              Config {report.summary.configuration_ready_accounts} · Connected verified{" "}
              {report.summary.connection_verified_accounts} · Live certified{" "}
              {report.summary.live_certified_accounts}
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Platform configuration readiness</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <Badge tone={stateTone(report.platform.configuration_ready)}>
            {report.platform.configuration_ready ? "platform configuration ready" : "platform not ready"}
          </Badge>
          <ul className="space-y-1 text-sm">
            {report.platform.checks.map((c) => (
              <li key={c.name} className="flex flex-wrap gap-2 border-b border-[var(--border)] py-2">
                <span className="font-mono text-xs">{c.name}</span>
                <Badge
                  tone={c.present && c.strong ? "success" : c.required_for_live ? "warning" : "default"}
                >
                  {!c.present ? "missing" : c.strong ? "ok" : "weak"}
                </Badge>
                <span className="text-xs text-[var(--muted-foreground)]">
                  {c.required_for_live ? "required for live" : "optional"}
                </span>
                <span className="w-full text-xs text-[var(--muted-foreground)]">{c.note}</span>
              </li>
            ))}
          </ul>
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
                    <th>Meta API</th>
                    <th>Phone / WABA</th>
                    <th>Webhook / templates</th>
                    <th>Last inbound</th>
                    <th>Last outbound</th>
                    <th>States</th>
                  </tr>
                </thead>
                <tbody>
                  {report.tenants.map((t) => (
                    <tr key={t.account_id}>
                      <td>
                        <p className="font-medium">{t.slug}</p>
                        <p className="text-xs text-[var(--muted-foreground)]">
                          {t.mode}
                          {t.is_demo ? " · demo" : ""}
                        </p>
                        {t.last_wa_error ? (
                          <p className="text-xs text-red-600">Error: {t.last_wa_error}</p>
                        ) : null}
                      </td>
                      <td>
                        <Badge
                          tone={
                            t.meta_api_connection_status === "verified" ? "success" : "warning"
                          }
                        >
                          {t.meta_api_connection_status}
                        </Badge>
                        <p className="mt-1 text-[10px] text-[var(--muted-foreground)]">
                          {t.last_connection_test_at
                            ? formatDate(t.last_connection_test_at)
                            : "never tested"}
                        </p>
                      </td>
                      <td className="text-xs">
                        Phone {t.phone_registration_status}
                        <br />
                        WABA {t.waba_configured ? "set" : "—"}
                        <br />
                        Token {t.access_token_configured ? "set" : "—"}
                        {t.token_encryption_ok === false ? " (decrypt fail)" : ""}
                      </td>
                      <td className="text-xs">
                        Webhook verify {t.webhook_verify_configured ? "set" : "—"}
                        <br />
                        Inbound evidence {t.webhook_inbound_evidence ? "yes" : "no"}
                        <br />
                        Templates {t.template_sync_status}
                        {t.templates_synced_at ? ` · ${formatDate(t.templates_synced_at)}` : ""}
                      </td>
                      <td className="text-xs">
                        {t.last_inbound_at ? formatDate(t.last_inbound_at) : "—"}
                        {t.last_inbound_provider_message_id_sanitized ? (
                          <>
                            <br />
                            id {t.last_inbound_provider_message_id_sanitized}
                          </>
                        ) : null}
                      </td>
                      <td className="text-xs">
                        {t.last_outbound_live_at ? formatDate(t.last_outbound_live_at) : "—"}
                        {t.last_outbound_provider_message_id_sanitized ? (
                          <>
                            <br />
                            id {t.last_outbound_provider_message_id_sanitized}
                          </>
                        ) : null}
                        {t.last_delivery_or_read_at ? (
                          <>
                            <br />
                            delivered/read {formatDate(t.last_delivery_or_read_at)}
                          </>
                        ) : null}
                      </td>
                      <td className="space-y-1">
                        <Badge tone={stateTone(t.configuration_ready)} className="block w-fit">
                          config {t.configuration_ready ? "ready" : "no"}
                        </Badge>
                        <Badge tone={stateTone(t.connection_verified)} className="block w-fit">
                          conn {t.connection_verified ? "verified" : "no"}
                        </Badge>
                        <Badge tone={stateTone(t.live_certified)} className="block w-fit">
                          live {t.live_certified ? "certified" : "no"}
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

      <Card>
        <CardHeader>
          <CardTitle>Staging evidence ledger</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-[var(--muted-foreground)]">
            Immutable Meta traffic evidence for environment{" "}
            <code>staging</code>. Fixtures/demo never qualify as live. Multi-tenant certified:{" "}
            {report.multi_tenant.ok ? "yes" : "no"} (
            {report.multi_tenant.tenant_ids.length} tenants). Template certified accounts:{" "}
            {report.summary.template_certified_accounts}.
          </p>
          {report.evidence_history.length === 0 ? (
            <p className="text-sm text-[var(--muted-foreground)]">
              No staging ledger rows yet — real Meta probe / webhook / send traffic required.
            </p>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>When</th>
                    <th>Type</th>
                    <th>Live?</th>
                    <th>Status</th>
                    <th>Message id</th>
                    <th>Tenant / WABA</th>
                  </tr>
                </thead>
                <tbody>
                  {report.evidence_history.map((e) => (
                    <tr key={e.id}>
                      <td className="text-xs">{formatDate(e.occurred_at)}</td>
                      <td className="text-xs font-mono">{e.event_type}</td>
                      <td>
                        <Badge tone={e.qualifies_as_live ? "success" : "warning"}>
                          {e.qualifies_as_live ? "live" : "no"}
                        </Badge>
                      </td>
                      <td className="text-xs">{e.status || "—"}</td>
                      <td className="text-xs font-mono">
                        {e.provider_message_id_sanitized || "—"}
                      </td>
                      <td className="text-xs">
                        {e.account_id ? e.account_id.slice(0, 8) + "…" : "platform"}
                        {e.waba_id ? (
                          <>
                            <br />
                            waba {e.waba_id.slice(0, 6)}…
                          </>
                        ) : null}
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
        Generated {report.generated_at}. See{" "}
        <code>docs/whatsapp/META_LIVE_STAGING_REPORT.md</code>. Demo mode remains available without
        Meta secrets.
      </p>
    </div>
  );
}
