import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getDealerContext } from "@/lib/session";
import { getCampaigns, getListings } from "@/lib/queries";
import { formatDate, formatInr } from "@/lib/utils";
import { ApiForm, StatusAction } from "@/components/portal/forms";

export default async function CampaignsPage() {
  const { account } = await getDealerContext();
  const [campaigns, listings] = await Promise.all([
    getCampaigns(account.id),
    getListings(account.id),
  ]);

  return (
    <div className="space-y-6 animate-rise">
      <div>
        <h1 className="font-display text-3xl text-[var(--ink)]">Campaigns</h1>
        <p className="text-[var(--muted)]">Attribute leads and spend across acquisition channels.</p>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>{campaigns.length} campaigns</CardTitle>
          </CardHeader>
          <CardContent>
            {campaigns.length === 0 ? (
              <p className="py-8 text-center text-sm text-[var(--muted)]">No campaigns yet.</p>
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>Source</th>
                      <th>Spend</th>
                      <th>Events</th>
                      <th>Leads</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {campaigns.map((c) => (
                      <tr key={c.id}>
                        <td>
                          <p className="font-medium">{c.name}</p>
                          <p className="text-xs text-[var(--muted)]">
                            {c.campaign_key} · {formatDate(c.created_at)}
                          </p>
                        </td>
                        <td>
                          <Badge>{c.source}</Badge>
                          {c.medium && (
                            <span className="ml-1 text-xs text-[var(--muted)]">{c.medium}</span>
                          )}
                        </td>
                        <td>{formatInr(c.spend_inr)}</td>
                        <td>{c.event_count}</td>
                        <td>{c.lead_count}</td>
                        <td>
                          <StatusAction
                            action="/api/campaigns"
                            method="DELETE"
                            body={{ id: c.id }}
                            label="Delete"
                            variant="outline"
                          />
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
            <CardTitle>New campaign</CardTitle>
          </CardHeader>
          <CardContent>
            <ApiForm action="/api/campaigns" method="POST" submitLabel="Create">
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <Label htmlFor="name">Name</Label>
                  <Input id="name" name="name" required />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="source">Source</Label>
                  <Input id="source" name="source" defaultValue="facebook" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="medium">Medium</Label>
                  <Input id="medium" name="medium" defaultValue="cpc" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="campaign_key">Campaign key</Label>
                  <Input id="campaign_key" name="campaign_key" placeholder="fb_spring_26" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="spend_inr">Spend (INR)</Label>
                  <Input id="spend_inr" name="spend_inr" type="number" defaultValue={0} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="listing_id">Listing</Label>
                  <select
                    id="listing_id"
                    name="listing_id"
                    className="flex h-10 w-full rounded-md border border-[var(--line)] bg-white px-3 text-sm"
                  >
                    <option value="">Optional</option>
                    {listings.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.title}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="landing_path">Landing path</Label>
                  <Input
                    id="landing_path"
                    name="landing_path"
                    defaultValue={`/site/${account.slug}`}
                  />
                </div>
              </div>
            </ApiForm>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
