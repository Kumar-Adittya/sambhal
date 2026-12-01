import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  AgentConversionChart,
  ConversionFunnelChart,
  LeadsByPortalChart,
  MonthlyEnquiryChart,
  PropertyEnquiryChart,
  PublicationTrendChart,
  VisitsByPortalChart,
} from "@/components/portal/portal-analytics-charts";
import { getPortalDashboardAnalytics } from "@/lib/integrations/portals/portal-analytics";
import { PORTAL_CODES } from "@/lib/integrations/portals/types";
import { spGet } from "@/lib/list-query";
import { getDealerContext } from "@/lib/session";
import { formatInr } from "@/lib/utils";
import { sourceLabel } from "@/lib/ui-format";

const METRIC_HELP: Record<string, string> = {
  "Properties distributed":
    "Distinct inventory items sent to any portal (excludes draft-only rows).",
  "Active portal listings":
    "Confirmed live publications only. Demo and unconfirmed statuses are excluded.",
  "Pending publications": "Queued, processing, or awaiting partner approval.",
  "Failed publications": "Failed, validation failed, or rejected listings.",
  "Total enquiries": "CRM leads whose source is one of the five portals.",
  "Qualified leads": "Portal leads in qualified or later pipeline stages (not lost).",
  "Site visits": "Visits linked to portal-sourced leads.",
  "Converted leads": "Portal leads with status converted.",
  "Conversion rate": "Converted ÷ total portal enquiries for the selected filters.",
};

export default async function PortalAnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const from = spGet(sp, "from") || undefined;
  const to = spGet(sp, "to") || undefined;
  const portal = spGet(sp, "portal", "all");
  const { account, profile } = await getDealerContext();

  const data = await getPortalDashboardAnalytics(account.id, { from, to, portal });
  const s = data.summary;

  const kpis: [string, string | number][] = [
    ["Properties distributed", s.properties_distributed],
    ["Active portal listings", s.active_portal_listings],
    ["Pending publications", s.pending_publications],
    ["Failed publications", s.failed_publications],
    ["Total enquiries", s.total_enquiries],
    ["Qualified leads", s.qualified_leads],
    ["Site visits", s.site_visits],
    ["Converted leads", s.converted_leads],
    ["Conversion rate", `${s.conversion_rate}%`],
  ];

  const exportQs = new URLSearchParams();
  if (from) exportQs.set("from", from);
  if (to) exportQs.set("to", to);
  const exportSuffix = exportQs.toString() ? `&${exportQs.toString()}` : "";

  return (
    <div className="space-y-6 animate-rise">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold leading-8 tracking-tight">Portal analytics</h1>
          <p className="mt-1 text-muted-foreground">
            Distribution and enquiry performance for {profile?.business_name || account.slug}.
            Demo listings ({s.demo_listings}) are shown separately from live published counts.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href={`/api/reports/export?type=portal_performance&format=csv${exportSuffix}`}>
              Export CSV
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href={`/api/reports/export?type=portal_performance&format=xlsx${exportSuffix}`}>
              Export Excel
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href="/portal/sync-monitor">Sync monitor</Link>
          </Button>
        </div>
      </div>

      <form className="flex flex-wrap items-end gap-3 rounded-lg border border-border p-3">
        <div>
          <Label htmlFor="from">From</Label>
          <Input id="from" name="from" type="date" defaultValue={from || ""} className="mt-1 w-40" />
        </div>
        <div>
          <Label htmlFor="to">To</Label>
          <Input id="to" name="to" type="date" defaultValue={to || ""} className="mt-1 w-40" />
        </div>
        <div>
          <Label htmlFor="portal">Portal</Label>
          <select
            id="portal"
            name="portal"
            defaultValue={portal}
            className="mt-1 flex h-10 w-44 rounded-md border border-border bg-background px-3 text-sm"
          >
            <option value="all">All portals</option>
            {PORTAL_CODES.map((c) => (
              <option key={c} value={c}>
                {sourceLabel(c)}
              </option>
            ))}
          </select>
        </div>
        <Button type="submit" size="sm">
          Apply
        </Button>
        <Button asChild variant="ghost" size="sm">
          <Link href="/portal/portal-analytics">Clear</Link>
        </Button>
      </form>

      <div className="kpi-grid">
        {kpis.map(([label, value]) => (
          <Card key={label}>
            <CardContent className="p-4">
              <p
                className="text-xs font-medium text-muted-foreground"
                title={METRIC_HELP[label]}
              >
                {label}
              </p>
              <p className="mt-2 text-2xl font-semibold tabular">{value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div>
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">Portal performance</h2>
          <p className="text-xs text-muted-foreground">
            Ranked by conversion, then enquiries, then live publications
          </p>
        </div>
        {data.performance.length === 0 ? (
          <Card>
            <CardContent className="p-6 text-sm text-muted-foreground">
              No portal performance data for these filters.
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {data.performance.map((row) => (
              <Card key={row.portal_code}>
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between gap-2">
                    <CardTitle className="text-base">{sourceLabel(row.portal_code)}</CardTitle>
                    <Badge tone={row.rank === 1 ? "success" : "outline"}>#{row.rank}</Badge>
                  </div>
                </CardHeader>
                <CardContent className="grid grid-cols-2 gap-2 text-sm">
                  <div>
                    <p className="text-xs text-muted-foreground" title="Confirmed live publications only">
                      Published
                    </p>
                    <p className="font-medium tabular">{row.published_listings}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground" title="demo_simulated rows — not counted as published">
                      Demo
                    </p>
                    <p className="font-medium tabular">{row.demo_listings}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Enquiries</p>
                    <p className="font-medium tabular">{row.total_enquiries}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Unique customers</p>
                    <p className="font-medium tabular">{row.unique_customers}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Qualified</p>
                    <p className="font-medium tabular">{row.qualified_leads}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Site visits</p>
                    <p className="font-medium tabular">{row.site_visits}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Converted</p>
                    <p className="font-medium tabular">{row.converted_leads}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Conversion</p>
                    <p className="font-medium tabular">{row.conversion_rate}%</p>
                  </div>
                  <div className="col-span-2">
                    <p
                      className="text-xs text-muted-foreground"
                      title="Shown only when marketing campaign spend exists for this portal source"
                    >
                      Cost per lead
                    </p>
                    <p className="font-medium tabular">
                      {row.cost_per_lead != null
                        ? formatInr(row.cost_per_lead)
                        : "— (no spend data)"}
                    </p>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Leads by portal</CardTitle>
          </CardHeader>
          <CardContent>
            <LeadsByPortalChart data={data.charts.leads_by_portal} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Monthly enquiry trends</CardTitle>
          </CardHeader>
          <CardContent>
            <MonthlyEnquiryChart data={data.charts.monthly_trends} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Property-wise enquiry performance</CardTitle>
          </CardHeader>
          <CardContent>
            <PropertyEnquiryChart data={data.charts.property_performance} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Agent-wise lead conversion</CardTitle>
          </CardHeader>
          <CardContent>
            <AgentConversionChart data={data.charts.agent_conversion} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Portal-wise site visits</CardTitle>
          </CardHeader>
          <CardContent>
            <VisitsByPortalChart data={data.charts.visits_by_portal} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Lead conversion funnel</CardTitle>
          </CardHeader>
          <CardContent>
            <ConversionFunnelChart data={data.charts.funnel} />
          </CardContent>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Publication success / failure trends</CardTitle>
          </CardHeader>
          <CardContent>
            <PublicationTrendChart data={data.charts.publication_trends} />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
