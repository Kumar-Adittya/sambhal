import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { getWhatsAppAdminHealthReport } from "@/lib/whatsapp/staging-readiness";
import { getPlatformMetaPublicConfig } from "@/lib/whatsapp/platform-meta";
import { listCertificationEvidence } from "@/lib/whatsapp/certification-evidence";
import { formatDate } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function AdminMetaWebhooksPage() {
  const [health, config] = await Promise.all([
    getWhatsAppAdminHealthReport(),
    getPlatformMetaPublicConfig(),
  ]);
  const evidence = await listCertificationEvidence({ limit: 40 });
  const webhookEvents = evidence.filter((e) =>
    ["webhook_verify", "inbound_message", "delivery_status"].includes(e.event_type),
  );
  const inboundTenants = health.tenants.filter((t) => t.webhook_inbound_evidence).length;

  return (
    <div className="space-y-6 animate-rise">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl text-[var(--foreground)]">Meta webhooks</h1>
          <p className="text-[var(--muted-foreground)]">
            Central callback diagnostics. No secrets or raw payloads are shown.
          </p>
        </div>
        <div className="flex flex-wrap gap-3 text-sm">
          <Link href="/admin/communications/meta" className="text-[var(--primary)] underline">
            ← Meta platform
          </Link>
          <Link href="/admin/whatsapp" className="text-[var(--primary)] underline">
            WhatsApp health
          </Link>
        </div>
      </div>

      <div className="kpi-grid">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-[var(--muted-foreground)]">Callback</p>
            <p className="mt-2 break-all font-mono text-sm">{config.webhook_callback_url}</p>
            <p className="mt-1 text-xs text-[var(--muted-foreground)]">Path {health.webhook.path}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-[var(--muted-foreground)]">Signature</p>
            <p className="mt-2 font-display text-xl">
              {health.webhook.signature_enforced ? "Enforced" : "Not enforced"}
            </p>
            <Badge tone={health.webhook.signature_enforced ? "success" : "warning"} className="mt-2">
              X-Hub-Signature-256
            </Badge>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-[var(--muted-foreground)]">Verify token</p>
            <p className="mt-2 font-display text-xl">
              {health.webhook.verify_token_configured ? "Configured" : "Missing"}
            </p>
            <p className="mt-1 text-xs text-[var(--muted-foreground)]">
              Hint {config.secrets.webhook_verify_token.hint || "—"}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-[var(--muted-foreground)]">Inbound evidence</p>
            <p className="mt-2 font-display text-2xl">{inboundTenants}</p>
            <p className="mt-1 text-xs text-[var(--muted-foreground)]">
              tenants with inbound · status {health.webhook.status}
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Recent webhook-related evidence</CardTitle>
        </CardHeader>
        <CardContent>
          {webhookEvents.length === 0 ? (
            <p className="text-sm text-[var(--muted-foreground)]">No evidence rows yet.</p>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>When</th>
                    <th>Type</th>
                    <th>Env</th>
                    <th>Live?</th>
                    <th>Status</th>
                    <th>Message id</th>
                  </tr>
                </thead>
                <tbody>
                  {webhookEvents.slice(0, 25).map((e) => (
                    <tr key={e.id}>
                      <td className="text-xs">{formatDate(e.occurred_at)}</td>
                      <td className="font-mono text-xs">{e.event_type}</td>
                      <td className="text-xs">{e.environment}</td>
                      <td>
                        <Badge tone={e.qualifies_as_live ? "success" : "default"}>
                          {e.qualifies_as_live ? "yes" : "no"}
                        </Badge>
                      </td>
                      <td className="text-xs">{e.status || "—"}</td>
                      <td className="font-mono text-[10px]">
                        {e.provider_message_id_sanitized || "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
