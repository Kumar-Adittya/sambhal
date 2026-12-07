import Link from "next/link";
import { ArrowDownRight, ArrowRight, ArrowUpRight, MessageSquare, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
import { ensureSeeded } from "@/lib/db";
import { cn } from "@/lib/utils";

const RANGES = [
  { key: "today", label: "7 days", days: 7 },
  { key: "week", label: "14 days", days: 14 },
  { key: "month", label: "30 days", days: 30 },
] as const;

const STATUS_LABEL: Record<string, string> = {
  new: "New",
  contacted: "Contacted",
  interested: "Interested",
  site_visit_scheduled: "Site Visit Scheduled",
  follow_up_required: "Follow-up Required",
  converted: "Converted",
  lost: "Lost",
  qualified: "Qualified",
  site_visit_completed: "Visited",
  negotiation: "Negotiation",
  quotation_sent: "Quotation sent",
};

const STATUS_TONE: Record<string, string> = {
  site_visit_scheduled: "brand",
  site_visit_completed: "brand",
  follow_up_required: "warning",
  quotation_sent: "brand",
  negotiation: "warning",
  converted: "success",
  lost: "danger",
};

function isoDay(d: Date) {
  return d.toISOString().slice(0, 10);
}

/** Fills missing days with zero and splits into the current window and the one before it. */
function splitSeries(rows: { day: string; count: number }[], days: number) {
  const byDay = new Map(rows.map((r) => [r.day, Number(r.count)]));
  const series: { day: string; count: number }[] = [];
  const today = new Date();
  for (let i = days * 2 - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setUTCDate(today.getUTCDate() - i);
    const key = isoDay(d);
    series.push({ day: key, count: byDay.get(key) ?? 0 });
  }
  const prev = series.slice(0, days);
  const cur = series.slice(days);
  return cur.map((c, i) => ({ day: c.day, count: c.count, previous: prev[i]?.count ?? 0 }));
}

function inrCompact(v: number) {
  if (v >= 1e7) return `₹${(v / 1e7).toFixed(v >= 1e9 ? 0 : 2).replace(/\.?0+$/, "")} Cr`;
  if (v >= 1e5) return `₹${(v / 1e5).toFixed(1).replace(/\.0$/, "")} L`;
  return formatInr(v);
}

function plural(n: number, one: string, many: string) {
  return `${n} ${n === 1 ? one : many}`;
}

function pctChange(cur: number, prev: number) {
  if (prev === 0) return cur > 0 ? 100 : 0;
  return Math.round(((cur - prev) / prev) * 1000) / 10;
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
}

function greeting() {
  const h = Number(
    new Intl.DateTimeFormat("en-IN", { hour: "numeric", hour12: false, timeZone: "Asia/Kolkata" }).format(
      new Date(),
    ),
  );
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

/** Midnight today in dealer time (IST, no DST) as a UTC instant. */
function startOfDealerDay() {
  const ist = new Date(Date.now() + 330 * 60000);
  ist.setUTCHours(0, 0, 0, 0);
  return new Date(ist.getTime() - 330 * 60000);
}

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string }>;
}) {
  await ensureSeeded();
  const { range: rangeParam } = await searchParams;
  const range = RANGES.find((r) => r.key === rangeParam) ?? RANGES[1];
  const { account, profile, user } = await getDealerContext();

  const [kpis, leads, visits, callbacks, chartRows] = await Promise.all([
    getDashboardKpis(account.id),
    getLeads(account.id),
    getVisits(account.id),
    getCallbacks(account.id, "pending"),
    getLeadChart(account.id, range.days * 2),
  ]);

  const chart = splitSeries(chartRows, range.days);
  const periodLeads = chart.reduce((s, d) => s + d.count, 0);
  const prevLeads = chart.reduce((s, d) => s + d.previous, 0);
  const leadDelta = pctChange(periodLeads, prevLeads);

  const followUpRequired = kpis.follow_up_required ?? 0;
  const newUncontacted = leads.filter((l) => l.status === "new");
  const followUpLeads = leads.filter((l) => l.status === "follow_up_required");
  const topLeads = [...leads]
    .filter((l) => !["lost", "converted"].includes(l.status))
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .slice(0, 6);
  // Upcoming = still-scheduled visits from the start of today (IST) onwards, soonest first.
  // Older "scheduled" rows are overdue and live on the Site visits page, so they no
  // longer push this week's bookings out of the four slots.
  const startOfToday = startOfDealerDay();
  const upcoming = visits
    .filter((v) => v.status === "scheduled" && new Date(v.scheduled_at) >= startOfToday)
    .slice(0, 4);
  const pipelineValue = leads
    .filter((l) => !["lost", "converted"].includes(l.status))
    .reduce((s, l) => s + Number(l.budget_max || 0), 0);
  const topSource = kpis.lead_sources?.[0];

  const firstName = (user.name || "").split(" ")[0] || "there";

  const stats = [
    {
      label: "New leads",
      value: periodLeads.toLocaleString("en-IN"),
      delta: `${Math.abs(leadDelta)}%`,
      up: leadDelta >= 0,
      context: "vs prior period",
      spark: chart.map((d) => d.count),
    },
    {
      label: "Follow-up required",
      value: followUpRequired.toLocaleString("en-IN"),
      context: topSource
        ? `Top source · ${topSource.source.replaceAll("_", " ")} (${topSource.count})`
        : `${newUncontacted.length} new not contacted`,
    },
    {
      label: "Site visits scheduled",
      value: kpis.visits_scheduled.toLocaleString("en-IN"),
      context: plural(kpis.pending_callbacks, "callback pending", "callbacks pending"),
    },
    {
      label: "Open pipeline",
      value: pipelineValue > 0 ? inrCompact(pipelineValue) : "—",
      context: `${kpis.conversion_rate}% lead conversion`,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold leading-8 tracking-tight">
            {greeting()}, {firstName}
          </h1>
          <p className="mt-1 text-muted-foreground">
            {periodLeads} new leads in the last {range.days} days for{" "}
            {profile?.business_name || account.slug}
            {followUpRequired > 0 ? `, ${followUpRequired} need follow-up` : ""}.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex gap-0.5 rounded-md bg-muted p-[3px]" role="tablist" aria-label="Range">
            {RANGES.map((r) => (
              <Link
                key={r.key}
                href={`/portal?range=${r.key}`}
                role="tab"
                aria-selected={range.key === r.key}
                className={cn(
                  "inline-flex h-[30px] items-center rounded-[6px] px-3 text-[13px] font-medium transition-colors",
                  range.key === r.key
                    ? "bg-card text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {r.label}
              </Link>
            ))}
          </div>
          <Link
            href="/portal/leads"
            className="inline-flex h-9 items-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:opacity-90"
          >
            Open leads
          </Link>
        </div>
      </div>

      {followUpLeads.length > 0 || newUncontacted.length > 0 || callbacks.length > 0 ? (
        <section
          data-smart-brief
          aria-label="Smart brief"
          className="overflow-hidden rounded-lg border border-border bg-card shadow-xs"
        >
          <div className="flex flex-col gap-4 p-4 sm:p-5 md:flex-row md:items-center md:gap-8">
            <div className="flex min-w-0 flex-1 items-start gap-3.5">
              <div
                className="grid h-10 w-10 shrink-0 place-items-center rounded-md border bg-brand-soft text-brand-soft-foreground"
                style={{ borderColor: "color-mix(in oklab, var(--primary) 18%, var(--border))" }}
              >
                <Sparkles className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-medium leading-4 text-brand-soft-foreground">Smart brief</p>
                <p className="mt-1 text-[15px] font-semibold leading-5 tracking-[-0.01em] text-foreground">
                  {followUpLeads.length > 0
                    ? `${followUpLeads.length} ${followUpLeads.length === 1 ? "lead needs" : "leads need"} follow-up`
                    : newUncontacted.length > 0
                      ? `${newUncontacted.length} new ${newUncontacted.length === 1 ? "lead hasn't" : "leads haven't"} been contacted yet`
                      : `${callbacks.length} ${callbacks.length === 1 ? "callback is" : "callbacks are"} waiting`}
                </p>
                <p className="mt-1 text-[13px] leading-[18px] text-muted-foreground">
                  {followUpLeads.length > 0
                    ? `${followUpLeads
                        .slice(0, 3)
                        .map((l) => l.name)
                        .join(", ")} ${followUpLeads.length === 1 ? "is" : "are"} marked Follow-up Required.`
                    : newUncontacted.length > 0
                      ? `${newUncontacted
                          .slice(0, 3)
                          .map((l) => l.name)
                          .join(", ")} ${newUncontacted.length === 1 ? "is" : "are"} still marked New.`
                      : `${callbacks
                          .slice(0, 3)
                          .map((c) => c.customer_name)
                          .join(", ")} asked for a call back.`}
                  {(followUpLeads.length > 0 || newUncontacted.length > 0) && callbacks.length > 0
                    ? ` ${callbacks.length} ${callbacks.length === 1 ? "callback is" : "callbacks are"} also pending.`
                    : ""}
                </p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:flex sm:shrink-0 sm:pl-[54px] md:pl-0">
              <Button asChild variant="outline" size="sm">
                <Link href="/portal/inbox">
                  <MessageSquare strokeWidth={1.75} aria-hidden />
                  WhatsApp inbox
                </Link>
              </Button>
              <Button asChild size="sm">
                <Link
                  href={
                    followUpLeads.length > 0
                      ? "/portal/leads?status=follow_up_required"
                      : newUncontacted.length > 0
                        ? "/portal/leads?status=new"
                        : "/portal/callbacks"
                  }
                >
                  {followUpLeads.length > 0
                    ? "Open follow-ups"
                    : newUncontacted.length > 0
                      ? "Open new leads"
                      : "Open callbacks"}
                  <ArrowRight strokeWidth={1.75} aria-hidden />
                </Link>
              </Button>
            </div>
          </div>
          <div
            className="grid grid-cols-3 divide-x divide-border border-t border-border text-[13px]"
            style={{ backgroundColor: "color-mix(in oklab, var(--muted) 55%, var(--card))" }}
          >
            {[
              { label: "Follow-ups", count: followUpLeads.length, href: "/portal/leads?status=follow_up_required" },
              { label: "New leads", count: newUncontacted.length, href: "/portal/leads?status=new" },
              { label: "Callbacks", count: callbacks.length, href: "/portal/callbacks" },
            ].map((s) => (
              <Link
                key={s.label}
                href={s.href}
                className="group flex min-w-0 items-center gap-2 px-4 py-2.5 transition-colors hover:bg-accent focus-visible:bg-accent focus-visible:outline-none sm:px-5"
              >
                <span
                  className={cn(
                    "font-semibold tabular-nums",
                    s.count > 0 ? "text-foreground" : "text-muted-foreground",
                  )}
                >
                  {s.count}
                </span>
                <span className="truncate text-muted-foreground group-hover:text-foreground">{s.label}</span>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      <div className="kpi-grid">
        {stats.map((s) => (
          <Card key={s.label} className="px-5 py-4">
            <p className="text-[13px] leading-[18px] text-muted-foreground">{s.label}</p>
            <p className="tabular mt-2 text-[28px] font-semibold leading-[34px] tracking-tight">{s.value}</p>
            <div className="mt-2 flex items-center justify-between gap-2 text-xs text-muted-foreground">
              <span>
                {"delta" in s && s.delta ? (
                  <span
                    className={cn(
                      "tabular mr-1 inline-flex items-center gap-0.5 font-medium",
                      s.up ? "text-success" : "text-destructive",
                    )}
                  >
                    {s.up ? (
                      <ArrowUpRight className="h-3 w-3" aria-hidden />
                    ) : (
                      <ArrowDownRight className="h-3 w-3" aria-hidden />
                    )}
                    {s.delta}
                  </span>
                ) : null}
                {s.context}
              </span>
              {"spark" in s && s.spark ? <Sparkline values={s.spark} /> : null}
            </div>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex-row items-start justify-between gap-3">
            <div>
              <CardTitle>Lead inflow</CardTitle>
              <CardDescription>
                {periodLeads} leads in {range.days} days,{" "}
                {leadDelta >= 0 ? `up ${leadDelta}%` : `down ${Math.abs(leadDelta)}%`} on the period before
              </CardDescription>
            </div>
            <div className="flex gap-4 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <i className="inline-block h-0.5 w-2.5 rounded bg-chart-1" />
                This period
              </span>
              <span className="inline-flex items-center gap-1.5">
                <i className="inline-block h-0.5 w-2.5 rounded bg-chart-2" />
                Previous
              </span>
            </div>
          </CardHeader>
          <CardContent>
            <LeadChart data={chart} />
          </CardContent>
          <div className="flex flex-wrap gap-x-6 gap-y-1 border-t border-border px-5 py-3 text-[13px] text-muted-foreground">
            <span>
              <b className="tabular mr-1 font-semibold text-foreground">{kpis.total_properties}</b>properties
            </span>
            <span>
              <b className="tabular mr-1 font-semibold text-foreground">{kpis.active_listings}</b>active listings
            </span>
            <span>
              <b className="tabular mr-1 font-semibold text-foreground">{kpis.total_leads}</b>leads in total
            </span>
            <span>
              <b className="tabular mr-1 font-semibold text-foreground">{kpis.new_leads_today}</b>new today
            </span>
          </div>
        </Card>

        <Card>
          <CardHeader className="flex-row items-start justify-between gap-3">
            <div>
              <CardTitle>Upcoming visits</CardTitle>
              <CardDescription>{kpis.visits_scheduled} scheduled</CardDescription>
            </div>
            <Link href="/portal/visits" className="text-[13px] font-medium text-primary hover:underline">
              View all
            </Link>
          </CardHeader>
          <CardContent>
            {upcoming.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">No upcoming visits.</p>
            ) : (
              <ul className="divide-y divide-border">
                {upcoming.map((v) => (
                  <li key={v.id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{v.customer_name}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {formatDateTime(v.scheduled_at)} · {v.listing_title || "General visit"}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
          {callbacks.length > 0 ? (
            <div className="border-t border-border px-5 pb-5 pt-4">
              <div className="mb-2 flex items-center justify-between">
                <p className="text-[13px] font-medium">{plural(callbacks.length, "pending callback", "pending callbacks")}</p>
                <Link href="/portal/callbacks" className="text-[13px] font-medium text-primary hover:underline">
                  Manage
                </Link>
              </div>
              <ul className="divide-y divide-border">
                {callbacks.slice(0, 3).map((c) => (
                  <li key={c.id} className="py-2 last:pb-0">
                    <p className="truncate font-medium">{c.customer_name}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {c.phone} · {c.preferred_at ? formatDateTime(c.preferred_at) : "As soon as possible"}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </Card>
      </div>

      <Card>
        <CardHeader className="flex-row items-start justify-between gap-3 pb-4">
          <div>
            <CardTitle>Recent leads</CardTitle>
            <CardDescription>Open pipeline, newest first</CardDescription>
          </div>
          <Link href="/portal/leads" className="text-[13px] font-medium text-primary hover:underline">
            View all
          </Link>
        </CardHeader>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Lead</th>
                <th>Requirement</th>
                <th>Stage</th>
                <th className="!text-right">Created</th>
              </tr>
            </thead>
            <tbody>
              {topLeads.map((l) => (
                <tr key={l.id}>
                  <td>
                    <Link href={`/portal/leads/${l.id}`} className="flex items-center gap-3">
                      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-muted text-[11px] font-semibold">
                        {initials(l.name)}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium">{l.name}</span>
                        <span className="block text-xs text-muted-foreground">{l.mobile}</span>
                      </span>
                    </Link>
                  </td>
                  <td>
                    <span className="block">
                      {l.interested_type || "Any"}
                      {l.budget_max ? ` · ${inrCompact(Number(l.budget_max))}` : ""}
                    </span>
                    <span className="block text-xs text-muted-foreground">{l.preferred_location || "—"}</span>
                  </td>
                  <td>
                    <Badge tone={STATUS_TONE[l.status] ?? "default"}>{STATUS_LABEL[l.status] ?? l.status}</Badge>
                  </td>
                  <td className="tabular whitespace-nowrap text-right text-muted-foreground">
                    {formatDateTime(l.created_at)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

function Sparkline({ values }: { values: number[] }) {
  const W = 72;
  const H = 24;
  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const pts = values.map((v, i) => [
    (i * W) / Math.max(values.length - 1, 1),
    H - 2 - ((v - min) / (max - min || 1)) * (H - 4),
  ]);
  const d = "M" + pts.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join(" L");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-6 w-[72px] shrink-0" aria-hidden>
      <path d={`${d} L${W} ${H} L0 ${H}Z`} fill="var(--chart-1)" opacity={0.1} />
      <path d={d} fill="none" stroke="var(--chart-1)" strokeWidth={1.5} />
    </svg>
  );
}
