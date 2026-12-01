import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getMetaConnection, listMetaCampaigns } from "@/lib/ads/meta";
import { getDealerContext } from "@/lib/session";
import { Target } from "lucide-react";
import { AdsConnectForm } from "./ads-connect-form";

export default async function AdsManagerPage() {
  const { account } = await getDealerContext();
  const [connection, campaigns] = await Promise.all([
    getMetaConnection(account.id),
    listMetaCampaigns(account.id),
  ]);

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
        <Badge tone={connection ? "success" : "warning"}>
          {connection ? `${connection.mode} connected` : "Not connected"}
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
              Link your Facebook Page so webhook leads resolve to this dealer account. Demo mode
              accepts test payloads without a live token.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {connection ? (
            <dl className="grid gap-2 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-muted-foreground">Page</dt>
                <dd className="font-medium">
                  {connection.facebook_page_name || connection.facebook_page_id || "—"}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Ad account</dt>
                <dd className="font-medium">{connection.meta_ad_account_id || "—"}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Status</dt>
                <dd className="font-medium capitalize">
                  {connection.connection_status || connection.mode}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Campaigns</dt>
                <dd className="font-medium">{campaigns.length}</dd>
              </div>
            </dl>
          ) : null}
          <AdsConnectForm
            initial={{
              mode: connection?.mode || "demo",
              facebook_page_id: connection?.facebook_page_id || "",
              facebook_page_name: connection?.facebook_page_name || "",
              meta_ad_account_id: connection?.meta_ad_account_id || "",
            }}
          />
          {campaigns.length > 0 ? (
            <ul className="divide-y divide-border rounded-lg border border-border">
              {campaigns.slice(0, 8).map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-3 px-4 py-2 text-sm">
                  <span>{c.name}</span>
                  <span className="text-muted-foreground">
                    {c.leads_count ?? 0} leads · {c.status}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
