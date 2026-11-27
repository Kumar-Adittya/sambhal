import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getDealerContext } from "@/lib/session";
import {
  getCampaigns,
  getDashboardKpis,
  getLeadChart,
  getWebsiteEventStats,
} from "@/lib/queries";
import { formatInr } from "@/lib/utils";
import { LeadChart } from "@/components/portal/lead-chart";

export default async function ReportsPage() {
  const { account, profile } = await getDealerContext();
  const [kpis, chart, events, campaigns] = await Promise.all([
    getDashboardKpis(account.id),
    getLeadChart(account.id, 30),
    getWebsiteEventStats(account.id),
    getCampaigns(account.id),
  ]);

  const chartData = chart.map((r) => ({
    day: r.day.slice(5),
    count: r.count,
  }));

  return (
    <div className="space-y-6 animate-rise">
      <div>
        <h1 className="font-display text-3xl text-[var(--ink)]">Reports</h1>
        <p className="text-[var(--muted)]">
          Performance snapshot for {profile?.business_name || account.slug}.
        </p>
      </div>

      <div className="kpi-grid">
        {[
          ["Conversion rate", `${kpis.conversion_rate}%`],
          ["Total leads", kpis.total_leads],
          ["Hot leads", kpis.hot_leads],
          ["Quotations sent", kpis.quotations_sent],
          ["Visits completed", kpis.visits_completed],
          ["Active listings", kpis.active_listings],
        ].map(([label, value]) => (
          <Card key={String(label)}>
            <CardContent className="p-4">
              <p className="text-xs uppercase tracking-wide text-[var(--muted)]">{label}</p>
              <p className="mt-2 font-display text-2xl">{value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Leads · 30 days</CardTitle>
          </CardHeader>
          <CardContent>
            {chartData.length === 0 ? (
              <p className="text-sm text-[var(--muted)]">No lead activity in this window.</p>
            ) : (
              <LeadChart data={chartData} />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Website events</CardTitle>
          </CardHeader>
          <CardContent>
            {events.length === 0 ? (
              <p className="text-sm text-[var(--muted)]">No website events recorded.</p>
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Event</th>
                      <th>Count</th>
                    </tr>
                  </thead>
                  <tbody>
                    {events.map((e) => (
                      <tr key={e.event_type}>
                        <td>{e.event_type}</td>
                        <td>{e.count}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Campaign ROI snapshot</CardTitle>
        </CardHeader>
        <CardContent>
          {campaigns.length === 0 ? (
            <p className="text-sm text-[var(--muted)]">No campaigns to report.</p>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Campaign</th>
                    <th>Spend</th>
                    <th>Leads</th>
                    <th>Cost / lead</th>
                  </tr>
                </thead>
                <tbody>
                  {campaigns.map((c) => (
                    <tr key={c.id}>
                      <td>{c.name}</td>
                      <td>{formatInr(c.spend_inr)}</td>
                      <td>{c.lead_count}</td>
                      <td>
                        {c.lead_count
                          ? formatInr(Math.round(c.spend_inr / c.lead_count))
                          : "—"}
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
