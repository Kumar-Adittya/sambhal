import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { getWhatsAppAdminHealthReport } from "@/lib/whatsapp/staging-readiness";
import {
  getPlatformMetaPublicConfig,
  listRecentPlatformAudits,
} from "@/lib/whatsapp/platform-meta";
import { MetaConfigForm } from "./meta-config-form";
import { OpsStatusForm } from "./ops-status-form";
import { formatDate } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function AdminMetaPlatformPage() {
  const [health, config, audits] = await Promise.all([
    getWhatsAppAdminHealthReport(),
    getPlatformMetaPublicConfig(),
    listRecentPlatformAudits(12),
  ]);

  return (
    <div className="space-y-6 animate-rise">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl text-[var(--foreground)]">Meta platform</h1>
          <p className="text-[var(--muted-foreground)]">
            Sambhaal central Meta Developer App — configure, monitor, and assert ops statuses.
            Secrets are never shown in full.
          </p>
        </div>
        <div className="flex flex-wrap gap-3 text-sm">
          <Link href="/admin/communications/meta/webhooks" className="text-[var(--primary)] underline">
            Webhooks
          </Link>
          <Link href="/admin/communications/meta/tenants" className="text-[var(--primary)] underline">
            Tenant connections
          </Link>
          <Link href="/admin/whatsapp" className="text-[var(--primary)] underline">
            WhatsApp health
          </Link>
          <Link href="/admin" className="text-[var(--primary)] underline">
            ← Super admin
          </Link>
        </div>
      </div>

      <div className="kpi-grid">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-[var(--muted-foreground)]">Computed config</p>
            <p className="mt-2 font-display text-xl">{config.computed_state}</p>
            <Badge tone={config.computed_state === "CONFIGURED" ? "success" : "warning"} className="mt-2">
              {config.precedence_policy} · {config.db_access}
            </Badge>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-[var(--muted-foreground)]">Configuration Ready</p>
            <p className="mt-2 font-display text-2xl">{health.configuration_ready ? "Yes" : "No"}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-[var(--muted-foreground)]">Connection Verified</p>
            <p className="mt-2 font-display text-2xl">{health.connection_verified ? "Yes" : "No"}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-[var(--muted-foreground)]">Live Certified</p>
            <p className="mt-2 font-display text-2xl">{health.live_certified ? "Yes" : "No"}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-[var(--muted-foreground)]">Connected tenants</p>
            <p className="mt-2 font-display text-2xl">{health.summary.connected_accounts}</p>
            <p className="mt-1 text-xs text-[var(--muted-foreground)]">
              WA rows {health.summary.total_accounts_with_wa} · Live certified{" "}
              {health.summary.live_certified_accounts}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-[var(--muted-foreground)]">Embedded Signup</p>
            <p className="mt-2 font-display text-xl">
              {config.embedded_signup_ready ? "Configured" : "Not ready"}
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Ops-asserted Meta approvals</CardTitle>
        </CardHeader>
        <CardContent>
          <OpsStatusForm initial={config.ops_status} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Platform configuration</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-xs text-[var(--muted-foreground)]">
            Callback URL:{" "}
            <span className="font-mono">{config.webhook_callback_url}</span>
          </p>
          <MetaConfigForm initial={config} />
        </CardContent>
      </Card>

      {health.operator_notes.length > 0 ? (
        <div className="rounded-md border border-amber-500/40 bg-amber-500/10 p-4 text-sm">
          <p className="font-medium">Operator notes</p>
          <ul className="mt-2 list-disc pl-5 space-y-1">
            {health.operator_notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Recent platform audit</CardTitle>
        </CardHeader>
        <CardContent>
          {audits.length === 0 ? (
            <p className="text-sm text-[var(--muted-foreground)]">No audit events yet.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {audits.map((a) => (
                <li key={a.id} className="border-b border-[var(--border)] py-2">
                  <span className="font-mono text-xs">{a.action}</span>
                  <span className="ml-2 text-xs text-[var(--muted-foreground)]">
                    {formatDate(a.created_at)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
