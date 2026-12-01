import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { LeadChart } from "@/components/portal/lead-chart";
import { BreakdownTable } from "@/components/reports/breakdown-table";
import { CustomReportStudio } from "@/components/reports/custom-report-studio";
import { OverallExtract } from "@/components/reports/overall-extract";
import { spGet } from "@/lib/list-query";
import { getDealerContext } from "@/lib/session";
import { REPORT_CATALOG, getOverallReport } from "@/lib/reports";
import { formatInr } from "@/lib/utils";

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const tab = spGet(sp, "tab", "overall");
  const from = spGet(sp, "from") || undefined;
  const to = spGet(sp, "to") || undefined;

  const { account, profile } = await getDealerContext();

  // Skip heavy overall aggregation when only the custom builder is open
  const overall =
    tab === "custom" ? null : await getOverallReport(account.id, { from, to });
  const kpis = overall?.kpis;
  const funnel = overall?.funnel || [];
  const chart = overall?.chart || [];
  const events = overall?.events || [];
  const breakdowns = overall?.breakdowns;

  const chartData = chart.map((r) => ({
    day: r.day.slice(5),
    count: r.count,
  }));

  const tabs = [
    { id: "overall", label: "Overall report" },
    { id: "custom", label: "Custom reports" },
  ] as const;

  const kpiCards: [string, string | number][] = kpis
    ? [
        ["Conversion rate", `${kpis.conversion_rate}%`],
        ["Total leads", kpis.total_leads],
        ["Follow-up required", kpis.follow_up_required ?? 0],
        ["Qualified leads", kpis.qualified_leads],
        ["Converted", kpis.converted_leads],
        ["Active listings", kpis.active_listings],
        ["Visits scheduled", kpis.visits_scheduled],
        ["Visits completed", kpis.visits_completed],
        ["Pending callbacks", kpis.pending_callbacks],
        ["Quotations sent", kpis.quotations_sent],
        ["Attribution spend", formatInr(kpis.attribution_spend)],
        ["Campaign leads", kpis.attribution_leads],
        ["QR scans", kpis.qr_scans],
        ["QR enquiries", kpis.qr_enquiries],
        ["WhatsApp chats", kpis.conversations],
        ["WA messages", kpis.wa_messages],
        ["Automations on", `${kpis.automation_enabled}/${kpis.automation_rules}`],
        ["Message templates", kpis.message_templates],
        ["Brochures", kpis.brochures],
        ["Brochure downloads", kpis.brochure_downloads],
        ["Comparisons", kpis.comparisons],
        ["Website events", kpis.website_events],
      ]
    : [];

  return (
    <div className="space-y-6 animate-rise">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-3xl text-[var(--foreground)]">Reports</h1>
          <p className="text-[var(--muted-foreground)]">
            Overall and custom extracts across CRM, operations, marketing, and digital for{" "}
            {profile?.business_name || account.slug}. {REPORT_CATALOG.length} report types.
          </p>
        </div>
        {tab === "overall" && <OverallExtract from={from} to={to} />}
      </div>

      <div className="flex flex-wrap gap-2 border-b border-[var(--border)] pb-3">
        {tabs.map((t) => {
          const qs = new URLSearchParams();
          qs.set("tab", t.id);
          if (from) qs.set("from", from);
          if (to) qs.set("to", to);
          const active = tab === t.id;
          return (
            <a
              key={t.id}
              href={`/portal/reports?${qs.toString()}`}
              className={`rounded-md px-3 py-1.5 text-sm transition ${
                active
                  ? "bg-[var(--primary)] text-white"
                  : "border border-[var(--border)] bg-card hover:bg-[var(--muted)]"
              }`}
            >
              {t.label}
            </a>
          );
        })}
      </div>

      {tab === "custom" || !breakdowns || !kpis ? (
        <Card>
          <CardHeader>
            <CardTitle>Custom report builder</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="mb-4 text-sm text-[var(--muted-foreground)]">
              Pick any module report, optional date range, run a preview, then extract CSV or Excel.
              Covers leads, inventory, visits, callbacks, quotations, WhatsApp, automations,
              campaigns, QR, microsite events, brochures, and comparisons.
            </p>
            <CustomReportStudio catalog={REPORT_CATALOG} />
          </CardContent>
        </Card>
      ) : (
        <>
          <Card>
            <CardContent className="p-4">
              <form
                action="/portal/reports"
                method="get"
                className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-end"
              >
                <input type="hidden" name="tab" value="overall" />
                <div className="space-y-1.5">
                  <Label htmlFor="from">From</Label>
                  <Input id="from" name="from" type="date" defaultValue={from || ""} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="to">To</Label>
                  <Input id="to" name="to" type="date" defaultValue={to || ""} />
                </div>
                <Button type="submit" size="sm">
                  Apply range
                </Button>
                <Button asChild type="button" size="sm" variant="outline">
                  <a href="/portal/reports?tab=overall">Clear</a>
                </Button>
              </form>
            </CardContent>
          </Card>

          <div className="kpi-grid">
            {kpiCards.map(([label, value]) => (
              <Card key={String(label)}>
                <CardContent className="p-4">
                  <p className="text-xs font-medium text-[var(--muted-foreground)]">{label}</p>
                  <p className="mt-2 font-display text-2xl">{value}</p>
                </CardContent>
              </Card>
            ))}
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Lead trend</CardTitle>
              </CardHeader>
              <CardContent>
                {chartData.length === 0 ? (
                  <p className="text-sm text-[var(--muted-foreground)]">No lead activity in this window.</p>
                ) : (
                  <LeadChart data={chartData} />
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Conversion funnel</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {funnel.map((stage, i) => {
                  const max = funnel[0]?.count || 1;
                  const pct = Math.round((stage.count / max) * 100);
                  return (
                    <div key={stage.stage}>
                      <div className="mb-1 flex items-center justify-between text-sm">
                        <span>
                          {i + 1}. {stage.stage}
                        </span>
                        <span className="font-medium">{stage.count}</span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-[var(--accent)]">
                        <div
                          className="h-full rounded-full bg-[var(--primary)]"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <Card>
              <CardHeader>
                <CardTitle>Leads</CardTitle>
              </CardHeader>
              <CardContent className="space-y-5">
                <BreakdownTable title="By status" rows={breakdowns.leadsByStatus} />
                <BreakdownTable title="By source" rows={breakdowns.leadsBySource} />
                <BreakdownTable title="By score" rows={breakdowns.leadsByScore} />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Inventory & operations</CardTitle>
              </CardHeader>
              <CardContent className="space-y-5">
                <BreakdownTable title="Listings by type" rows={breakdowns.listingsByType} />
                <BreakdownTable title="Availability" rows={breakdowns.listingsByAvail} />
                <BreakdownTable title="Visits by status" rows={breakdowns.visitsByStatus} />
                <BreakdownTable title="Callbacks by status" rows={breakdowns.callbacksByStatus} />
                <BreakdownTable
                  title="Quotations by status"
                  rows={breakdowns.quotationsByStatus}
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Marketing & digital</CardTitle>
              </CardHeader>
              <CardContent className="space-y-5">
                <div>
                  <p className="mb-2 text-sm font-medium">Message campaigns</p>
                  {breakdowns.messagingCampaigns.length === 0 ? (
                    <p className="text-sm text-[var(--muted-foreground)]">No WhatsApp/Email/SMS campaigns.</p>
                  ) : (
                    <div className="table-wrap">
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th>Channel</th>
                            <th>Status</th>
                            <th>Count</th>
                            <th>Sent</th>
                          </tr>
                        </thead>
                        <tbody>
                          {breakdowns.messagingCampaigns.map((r) => (
                            <tr key={`${r.channel}-${r.status}`}>
                              <td>
                                <Badge>{r.channel}</Badge>
                              </td>
                              <td>{r.status}</td>
                              <td>{r.count}</td>
                              <td>
                                {r.sent}/{r.audience}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
                <BreakdownTable
                  title="QR by kind"
                  rows={breakdowns.qrStats.map((r) => ({
                    key: r.kind,
                    count: r.count,
                    total: r.scans,
                  }))}
                />
                <div className="space-y-1 text-sm">
                  <p className="font-medium">WhatsApp inbox</p>
                  <p className="text-[var(--muted-foreground)]">
                    {breakdowns.inbox.conversations} chats · {breakdowns.inbox.open} open ·{" "}
                    {breakdowns.inbox.unread} unread · {breakdowns.inbox.messages} messages (
                    {breakdowns.inbox.inbound} in / {breakdowns.inbox.outbound} out)
                  </p>
                </div>
                <div className="space-y-1 text-sm">
                  <p className="font-medium">Automations</p>
                  <p className="text-[var(--muted-foreground)]">
                    {breakdowns.automations.enabled}/{breakdowns.automations.rules} enabled ·{" "}
                    {breakdowns.automations.logs} execution logs
                  </p>
                </div>
                <div className="space-y-1 text-sm">
                  <p className="font-medium">Assets</p>
                  <p className="text-[var(--muted-foreground)]">
                    {breakdowns.assets.brochures} brochures ({breakdowns.assets.downloads}{" "}
                    downloads) · {breakdowns.assets.comparisons} comparisons
                  </p>
                </div>
                <BreakdownTable
                  title="Website events"
                  rows={events.map((e) => ({ key: e.event_type, count: e.count }))}
                />
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Report catalog</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="mb-3 text-sm text-[var(--muted-foreground)]">
                Open Custom reports to run and extract any of these.
              </p>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {REPORT_CATALOG.map((r) => (
                  <a
                    key={r.id}
                    href="/portal/reports?tab=custom"
                    className="rounded-md border border-[var(--border)] bg-card p-3 transition hover:border-[var(--primary)]"
                  >
                    <p className="text-sm font-medium">{r.label}</p>
                    <p className="text-xs text-[var(--muted-foreground)]">{r.description}</p>
                  </a>
                ))}
              </div>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
