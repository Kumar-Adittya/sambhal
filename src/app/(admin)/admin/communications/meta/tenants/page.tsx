import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { getWhatsAppAdminHealthReport } from "@/lib/whatsapp/staging-readiness";
import { sql } from "@/lib/db";
import { maskMetaId } from "@/lib/whatsapp/platform-meta";
import { TenantMetaActions } from "../tenant-actions";
import { formatDate } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function AdminMetaTenantsPage() {
  const health = await getWhatsAppAdminHealthReport();
  const ids = health.tenants.map((t) => t.account_id);
  const extras =
    ids.length === 0
      ? []
      : await sql<{
          account_id: string;
          waba_id: string | null;
          phone_number_id: string | null;
          display_number: string | null;
          reauth_required_at: string | null;
          suspended_by_admin: boolean | null;
        }>(
          `select account_id, waba_id, phone_number_id, display_number, reauth_required_at,
                  suspended_by_admin
           from account_wa
           where account_id in (${ids.map((_, i) => `$${i + 1}`).join(", ")})`,
          ids,
        );
  const byId = new Map(extras.map((r) => [r.account_id, r]));

  return (
    <div className="space-y-6 animate-rise">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl text-[var(--foreground)]">
            Tenant WhatsApp connections
          </h1>
          <p className="text-[var(--muted-foreground)]">
            Monitor dealer Meta connections. Conversation content is not available here.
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

      <Card>
        <CardHeader>
          <CardTitle>
            Connections ({health.summary.total_accounts_with_wa})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {health.tenants.length === 0 ? (
            <p className="text-sm text-[var(--muted-foreground)]">No WhatsApp rows yet.</p>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Tenant</th>
                    <th>WABA / Phone</th>
                    <th>Connection</th>
                    <th>Evidence</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {health.tenants.map((t) => {
                    const extra = byId.get(t.account_id);
                    return (
                      <tr key={t.account_id}>
                        <td>
                          <p className="font-medium">{t.slug}</p>
                          <p className="font-mono text-[10px] text-[var(--muted-foreground)]">
                            {t.account_id.slice(0, 8)}…
                          </p>
                          <p className="text-xs text-[var(--muted-foreground)]">
                            {t.mode}
                            {t.is_demo ? " · demo" : ""}
                            {extra?.suspended_by_admin ? " · suspended by admin" : ""}
                            {extra?.reauth_required_at ? " · reauth requested" : ""}
                          </p>
                        </td>
                        <td className="text-xs">
                          WABA {maskMetaId(extra?.waba_id) || (t.waba_configured ? "set" : "—")}
                          <br />
                          Phone{" "}
                          {maskMetaId(extra?.phone_number_id) ||
                            t.phone_registration_status}
                          <br />
                          Display {extra?.display_number || "—"}
                        </td>
                        <td>
                          <Badge
                            tone={
                              t.connection_status === "connected"
                                ? "success"
                                : t.connection_status === "error"
                                  ? "warning"
                                  : "default"
                            }
                          >
                            {t.connection_status}
                          </Badge>
                          <p className="mt-1 text-[10px] text-[var(--muted-foreground)]">
                            {t.last_connection_test_at
                              ? formatDate(t.last_connection_test_at)
                              : "never tested"}
                          </p>
                          {t.last_wa_error ? (
                            <p className="text-[10px] text-red-600">{t.last_wa_error}</p>
                          ) : null}
                        </td>
                        <td className="text-xs">
                          Config {t.configuration_ready ? "yes" : "no"}
                          <br />
                          Verified {t.connection_verified ? "yes" : "no"}
                          <br />
                          Live {t.live_certified ? "yes" : "no"}
                          <br />
                          In {t.last_inbound_at ? formatDate(t.last_inbound_at) : "—"} / Out{" "}
                          {t.last_outbound_live_at ? formatDate(t.last_outbound_live_at) : "—"}
                        </td>
                        <td>
                          <TenantMetaActions accountId={t.account_id} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
