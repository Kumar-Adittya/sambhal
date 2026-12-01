import { Suspense } from "react";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { listMetaCampaigns } from "@/lib/ads/meta";
import { getMetaIntegrationSnapshot } from "@/lib/ads/health";
import { metaOAuthConfigured } from "@/lib/ads/graph";
import { listCampaignsDetailed } from "@/lib/ads/campaigns";
import { PROPERTY_CAMPAIGN_TEMPLATES } from "@/lib/ads/templates";
import { evaluateInstagramAdvertisingEligibility } from "@/lib/ads/instagram";
import { getDealerContext } from "@/lib/session";
import { canUseFeature } from "@/lib/billing/tenant-entitlements";
import { FeatureLocked } from "@/components/portal/feature-locked";
import { Target } from "lucide-react";
import { AdsConnectForm } from "./ads-connect-form";
import { AdsCampaignPanel } from "./ads-campaign-panel";

export default async function AdsManagerPage() {
  const { account } = await getDealerContext();
  const gate = await canUseFeature(account.id, "ad_manager");
  if (!gate.allowed) {
    return <FeatureLocked featureLabel="Ads manager" featureKey="ad_manager" />;
  }
  const [campaigns, snapshot, detailedCampaigns, instagram] = await Promise.all([
    listMetaCampaigns(account.id),
    getMetaIntegrationSnapshot(account.id),
    listCampaignsDetailed(account.id),
    evaluateInstagramAdvertisingEligibility(account.id),
  ]);
  const { health, assets } = snapshot;
  const connection = health;

  const badgeTone =
    health.state === "connected"
      ? "success"
      : health.state === "not_connected" || health.state === "disconnected"
        ? "warning"
        : "danger";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold leading-8 tracking-tight">Ads manager</h1>
          <p className="mt-1 max-w-2xl text-muted-foreground">
            Connect Meta Lead Ads so enquiries land in CRM with campaign attribution. Spend figures
            only appear after an authorized sync — never invented.
          </p>
        </div>
        <Badge tone={badgeTone as "success" | "warning" | "danger"}>
          {health.displayLabel}
          {health.isDemo ? " · demo" : health.mode === "live" ? " · live" : ""}
        </Badge>
      </div>

      <Card>
        <CardHeader className="flex-row items-start gap-3 space-y-0">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand-soft-foreground">
            <Target className="h-5 w-5" aria-hidden />
          </div>
          <div className="min-w-0 space-y-1">
            <CardTitle>Meta Lead Ads</CardTitle>
            <CardDescription>
              Authorize Facebook and Instagram assets with official Meta OAuth. Demo lead ingest stays
              separate and never pretends to be a live Meta connection.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {connection.state !== "not_connected" ? (
            <dl className="grid gap-2 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-muted-foreground">Page</dt>
                <dd className="font-medium">
                  {connection.facebookPage?.name ||
                    connection.facebookPage?.id ||
                    "—"}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Instagram</dt>
                <dd className="font-medium">
                  {connection.instagram?.name || connection.instagram?.id || "—"}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Ad account</dt>
                <dd className="font-medium">{connection.adAccountId || "—"}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Campaigns</dt>
                <dd className="font-medium">{campaigns.length}</dd>
              </div>
            </dl>
          ) : null}
          <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
            <AdsConnectForm
              initial={{
                mode: health.mode === "live" ? "live" : "demo",
                facebook_page_id: health.facebookPage?.id || "",
                facebook_page_name: health.facebookPage?.name || "",
                meta_ad_account_id: health.adAccountId || "",
              }}
              health={health}
              assets={assets}
              oauthConfigured={metaOAuthConfigured()}
            />
          </Suspense>
          <AdsCampaignPanel
            campaigns={detailedCampaigns as never}
            templates={PROPERTY_CAMPAIGN_TEMPLATES}
            instagram={instagram}
          />
          {campaigns.length > 0 ? (
            <p className="text-xs text-muted-foreground">
              Showing {campaigns.length} campaign row(s). Spend figures appear only after live Meta
              insights sync — unavailable metrics are never shown as zero.
            </p>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
