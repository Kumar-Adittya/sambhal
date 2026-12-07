import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { getDealerContext } from "@/lib/session";
import { canUseFeature } from "@/lib/billing/tenant-entitlements";
import { getCampaignDashboard, listVoiceCampaigns } from "@/lib/voice/campaigns";
import { formatDateTime } from "@/lib/utils";
import { SettingsShortcut } from "@/components/settings/settings-shortcut";

export default async function CallCampaignsPage() {
  const { account } = await getDealerContext();
  const gate = await canUseFeature(account.id, "call_campaigns");
  if (!gate.allowed) {
    return (
      <div className="space-y-4 animate-rise">
        <h1 className="font-display text-3xl">Call Campaigns</h1>
        <p className="text-[var(--muted-foreground)]">
          Your plan does not include call campaigns. Upgrade or ask an admin to enable{" "}
          <code>call_campaigns</code>.
        </p>
      </div>
    );
  }

  const [dashboard, campaigns] = await Promise.all([
    getCampaignDashboard(account.id),
    listVoiceCampaigns(account.id),
  ]);

  return (
    <div className="space-y-6 animate-rise">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl text-[var(--foreground)]">Call Campaigns</h1>
          <p className="text-[var(--muted-foreground)]">
            Agent-assisted and automated voice campaigns with consent gates. Mock provider by
            default — live dials require operator authorization.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
        <SettingsShortcut section="voice" label="Voice settings" />
        <Link
          href="/portal/communication/call-campaigns/new"
          className="rounded-md bg-[var(--primary)] px-4 py-2 text-sm text-[var(--primary-foreground)]"
        >
          Create campaign
        </Link>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ["Campaigns", dashboard.campaigns.total],
          ["Running", dashboard.campaigns.running],
          ["Calls (30d)", dashboard.calls.initiated],
          ["Answered (30d)", dashboard.calls.answered],
        ].map(([label, value]) => (
          <Card key={String(label)}>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-[var(--muted-foreground)]">
                {label}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-2xl font-semibold">{value}</CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Campaigns</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {campaigns.length === 0 ? (
            <p className="text-sm text-[var(--muted-foreground)]">No call campaigns yet.</p>
          ) : (
            <div className="divide-y divide-[var(--border)]">
              {campaigns.map((c) => (
                <Link
                  key={String(c.id)}
                  href={`/portal/communication/call-campaigns/${c.id}`}
                  className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm hover:bg-[var(--muted)]/40"
                >
                  <div>
                    <p className="font-medium">{String(c.name)}</p>
                    <p className="text-[var(--muted-foreground)]">
                      {String(c.mode)} · {formatDateTime(String(c.created_at))}
                    </p>
                  </div>
                  <Badge tone="outline">{String(c.status)}</Badge>
                </Link>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
