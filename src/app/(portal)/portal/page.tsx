import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { LeadChart } from "@/components/portal/lead-chart";
import { getDealerContext } from "@/lib/session";
import {
  getCallbacks,
  getDashboardKpis,
  getLeadChart,
  getLeads,
  getVisits,
} from "@/lib/queries";
import { formatDateTime, formatInr } from "@/lib/utils";
import { ensureSeeded, sql } from "@/lib/db";

const RANGES = [
  { key: "today", label: "Today" },
  { key: "week", label: "This Week" },
  { key: "month", label: "This Month" },
] as const;

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string }>;
}) {
  await ensureSeeded();
  const { range: rangeParam } = await searchParams;
  const range = RANGES.some((r) => r.key === rangeParam) ? rangeParam! : "week";
  const { account, profile } = await getDealerContext();

  const [kpis, leads, visits, callbacks, chart, hotLeads] = await Promise.all([
    getDashboardKpis(account.id),
    getLeads(account.id),
    getVisits(account.id),
    getCallbacks(account.id, "pending"),
    getLeadChart(account.id, range === "today" ? 1 : range === "month" ? 30 : 14),
    sql<{ id: string; name: string; score: number; mobile: string; preferred_location: string | null }>(
      `select id, name, score, mobile, preferred_location from leads
       where account_id=$1 and score_label='hot' order by score desc limit 6`,
      [account.id],
    ),
  ]);

  const recentLeads = leads.slice(0, 6);
  const upcoming = visits.filter((v) => v.status === "scheduled").slice(0, 6);

  const kpiItems = [
    { label: "Properties", value: kpis.total_properties },
    { label: "Active listings", value: kpis.active_listings },
    { label: "Total leads", value: kpis.total_leads },
    { label: "New today", value: kpis.new_leads_today },
    { label: "Hot leads", value: kpis.hot_leads },
    { label: "Visits scheduled", value: kpis.visits_scheduled },
    { label: "Pending callbacks", value: kpis.pending_callbacks },
    { label: "Conversion", value: `${kpis.conversion_rate}%` },
  ];

  return (
    <div className="space-y-6 animate-rise">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl text-[var(--brand)]">
            {profile?.business_name || "Dealer"} dashboard
          </h1>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Pipeline snapshot for {account.slug}
          </p>
        </div>
        <div className="flex gap-2">
          {RANGES.map((r) => (
            <Link
              key={r.key}
              href={`/portal?range=${r.key}`}
              className={`rounded-md px-3 py-1.5 text-sm ${
                range === r.key
                  ? "bg-[var(--brand)] text-white"
                  : "border border-[var(--line)] bg-white hover:bg-[var(--surface-2)]"
              }`}
            >
              {r.label}
            </Link>
          ))}
        </div>
      </div>

      <div className="kpi-grid">
        {kpiItems.map((k) => (
          <Card key={k.label}>
            <CardContent className="p-4">
              <p className="text-xs uppercase tracking-wide text-[var(--muted)]">{k.label}</p>
              <p className="mt-1 font-display text-2xl text-[var(--ink)]">{k.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="font-display">Lead inflow</CardTitle>
          </CardHeader>
          <CardContent>
            <LeadChart data={chart} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="font-display">Hot leads</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {hotLeads.length === 0 ? (
              <p className="text-sm text-[var(--muted)]">No hot leads yet.</p>
            ) : (
              hotLeads.map((l) => (
                <Link
                  key={l.id}
                  href={`/portal/leads/${l.id}`}
                  className="flex items-center justify-between rounded-lg border border-[var(--line)] px-3 py-2 hover:bg-[var(--surface-2)]"
                >
                  <div>
                    <p className="text-sm font-medium">{l.name}</p>
                    <p className="text-xs text-[var(--muted)]">
                      {l.preferred_location || "—"} · {l.mobile}
                    </p>
                  </div>
                  <Badge tone="hot">{l.score}</Badge>
                </Link>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="font-display">Recent leads</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {recentLeads.map((l) => (
              <Link
                key={l.id}
                href={`/portal/leads/${l.id}`}
                className="block rounded-md border border-[var(--line)] px-3 py-2 text-sm hover:bg-[var(--surface-2)]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium">{l.name}</span>
                  <Badge tone={l.score_label}>{l.score_label}</Badge>
                </div>
                <p className="text-xs text-[var(--muted)]">
                  {l.status} · {formatDateTime(l.created_at)}
                  {l.budget_max ? ` · ${formatInr(Number(l.budget_max))}` : ""}
                </p>
              </Link>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="font-display">Upcoming visits</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {upcoming.length === 0 ? (
              <p className="text-sm text-[var(--muted)]">No scheduled visits.</p>
            ) : (
              upcoming.map((v) => (
                <div key={v.id} className="rounded-md border border-[var(--line)] px-3 py-2 text-sm">
                  <p className="font-medium">{v.customer_name}</p>
                  <p className="text-xs text-[var(--muted)]">
                    {formatDateTime(v.scheduled_at)} · {v.listing_title || "General"}
                  </p>
                </div>
              ))
            )}
            <Link href="/portal/visits" className="text-sm text-[var(--brand)] underline">
              View all visits
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="font-display">Pending callbacks</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {callbacks.slice(0, 6).map((c) => (
              <div key={c.id} className="rounded-md border border-[var(--line)] px-3 py-2 text-sm">
                <p className="font-medium">{c.customer_name}</p>
                <p className="text-xs text-[var(--muted)]">
                  {c.phone} · {c.preferred_at ? formatDateTime(c.preferred_at) : "ASAP"}
                </p>
              </div>
            ))}
            <Link href="/portal/callbacks" className="text-sm text-[var(--brand)] underline">
              Manage callbacks
            </Link>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
