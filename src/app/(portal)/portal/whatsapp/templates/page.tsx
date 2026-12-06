import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { getDealerContext } from "@/lib/session";
import { canUseFeature } from "@/lib/billing/tenant-entitlements";
import { FeatureLocked } from "@/components/portal/feature-locked";
import { listWaMessageTemplates, getTemplatesSyncedAt } from "@/lib/whatsapp/templates";
import { WaTemplatesActions } from "./templates-actions";

export default async function WhatsAppTemplatesPage() {
  const { account } = await getDealerContext();
  const gate = await canUseFeature(account.id, "whatsapp_inbox");
  if (!gate.allowed) {
    return <FeatureLocked featureLabel="WhatsApp templates" featureKey="whatsapp_inbox" />;
  }

  const [templates, syncedAt] = await Promise.all([
    listWaMessageTemplates(account.id, { limit: 200 }),
    getTemplatesSyncedAt(account.id),
  ]);

  return (
    <div className="space-y-6 animate-rise">
      <div>
        <p className="text-xs font-medium uppercase tracking-wide text-[var(--muted-foreground)]">
          WhatsApp · Meta templates
        </p>
        <h1 className="font-display text-3xl text-[var(--foreground)]">Message templates</h1>
        <p className="text-[var(--muted-foreground)]">
          Synced Meta-approved templates only. Status is never fabricated — sync from your WABA to
          refresh. Internal campaign templates remain separate under Communications.
        </p>
        <p className="mt-2 text-sm">
          <Link href="/portal/whatsapp" className="text-[var(--primary)] underline">
            ← Connections
          </Link>
          {" · "}
          <Link href="/portal/campaigns?tab=templates" className="text-[var(--primary)] underline">
            Campaign templates
          </Link>
        </p>
      </div>

      <WaTemplatesActions syncedAt={syncedAt} />

      <Card>
        <CardHeader>
          <CardTitle>Catalog ({templates.length})</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {templates.length === 0 ? (
            <p className="text-sm text-[var(--muted-foreground)]">
              No synced templates yet. Connect WhatsApp and run Sync.
            </p>
          ) : (
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--border)] text-[var(--muted-foreground)]">
                  <th className="py-2 pr-3">Name</th>
                  <th className="py-2 pr-3">Language</th>
                  <th className="py-2 pr-3">Category</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3">Preview</th>
                </tr>
              </thead>
              <tbody>
                {templates.map((t) => (
                  <tr key={t.id} className="border-b border-[var(--border)]/60 align-top">
                    <td className="py-2 pr-3 font-medium">{t.name}</td>
                    <td className="py-2 pr-3">{t.language}</td>
                    <td className="py-2 pr-3">{t.category || "—"}</td>
                    <td className="py-2 pr-3">
                      <Badge
                        tone={
                          t.status === "approved"
                            ? "success"
                            : t.status === "rejected" || t.status === "disabled"
                              ? "danger"
                              : "outline"
                        }
                      >
                        {t.status}
                      </Badge>
                    </td>
                    <td className="py-2 pr-3 text-[var(--muted-foreground)]">
                      {(t.body_preview || "").slice(0, 120) || "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
