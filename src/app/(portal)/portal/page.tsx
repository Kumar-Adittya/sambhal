import Link from "next/link";
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Handshake,
  ListChecks,
  MapPin,
  MessageSquare,
  Phone,
  PhoneCall,
  Sparkles,
  UserPlus,
} from "lucide-react";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ActivityChart, type ActivityPoint } from "@/components/portal/dashboard/activity-chart";
import { InventoryCard } from "@/components/portal/dashboard/inventory-card";
import { RangePicker } from "@/components/portal/dashboard/range-picker";
import { getDealerContext } from "@/lib/session";
import { getCallbacks, getDashboardKpis, getLeads, getListings, getVisits } from "@/lib/queries";
import { getDashboardActivity } from "@/lib/dashboard-queries";
import { ensureSeeded } from "@/lib/db";
import { cn } from "@/lib/utils";
import { LEAD_STATUS_LABEL, LEAD_STATUS_TONE, initials, inrCompact, plural, relativeTime } from "@/lib/ui-format";

const RANGES = [
  { key: "today", label: "7 days", days: 7 },
  { key: "week", label: "14 days", days: 14 },
  { key: "month", label: "30 days", days: 30 },
] as const;

const IST = "Asia/Kolkata";
const DAY_MS = 86_400_000;

/** Today in dealer time (IST) as YYYY-MM-DD. */
function istToday() {
  return new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
}

function addDays(day: string, n: number) {
  return new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
}

function daysBetween(from: string, to: string) {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS) + 1;
}

const isDay = (v?: string) => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));

/** Resolves ?range= (and ?from=&to= for custom) into an inclusive IST date window. */
function resolveRange(params: { range?: string; from?: string; to?: string }, today: string) {
  if (params.range === "custom" && isDay(params.from) && isDay(params.to)) {
    let to = params.to! > today ? today : params.to!;
    let from = params.from!;
    if (from > to) [from, to] = [to, from];
    // Keep custom windows to a year so the chart stays readable.
    if (daysBetween(from, to) > 366) from = addDays(to, -365);
    return { key: "custom", from, to, days: daysBetween(from, to) };
  }
  const preset = RANGES.find((r) => r.key === params.range) ?? RANGES[1];
  return { key: preset.key as string, from: addDays(today, -(preset.days - 1)), to: today, days: preset.days };
}

function fillDays(rows: ActivityPoint[], from: string, days: number): ActivityPoint[] {
  const byDay = new Map(rows.map((r) => [r.day, r]));
  return Array.from({ length: days }, (_, i) => {
    const day = addDays(from, i);
    return byDay.get(day) ?? { day, enquiries: 0, followups: 0, visits: 0, deals: 0 };
  });
}

function sum(rows: ActivityPoint[], key: keyof Omit<ActivityPoint, "day">) {
  return rows.reduce((s, r) => s + r[key], 0);
}

function pctChange(cur: number, prev: number) {
  if (prev === 0) return cur > 0 ? 100 : 0;
  return Math.round(((cur - prev) / prev) * 100);
}

function fmtDay(day: string, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" }) {
  return new Intl.DateTimeFormat("en-IN", { ...opts, timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));
}

function istParts(value: string | Date) {
  const d = typeof value === "string" ? new Date(value) : value;
  const f = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-IN", { ...o, timeZone: IST }).format(d);
  return {
    day: f({ day: "2-digit" }),
    month: f({ month: "short" }).toUpperCase(),
    weekday: f({ weekday: "short" }),
    time: f({ hour: "numeric", minute: "2-digit", hour12: true }).replace(" ", " "),
    date: f({ day: "numeric", month: "short" }),
    key: f({ year: "numeric", month: "2-digit", day: "2-digit" }).split("/").reverse().join("-"),
  };
}

function greeting() {
  const h = Number(
    new Intl.DateTimeFormat("en-IN", { hour: "numeric", hour12: false, timeZone: IST }).format(new Date()),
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

const capitalize = (s: string) => s.replaceAll("_", " ").replace(/^\w/, (c) => c.toUpperCase());

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string; from?: string; to?: string }>;
}) {
  await ensureSeeded();
  const params = await searchParams;
  const today = istToday();
  const range = resolveRange(params, today);
  const prevTo = addDays(range.from, -1);
  const prevFrom = addDays(prevTo, -(range.days - 1));
  const { account, profile, user } = await getDealerContext();

  const [kpis, leads, visits, callbacks, activityRows, prevRows, listings] = await Promise.all([
    getDashboardKpis(account.id),
    getLeads(account.id),
    getVisits(account.id),
    getCallbacks(account.id, "pending"),
    getDashboardActivity(account.id, range.from, range.to),
    getDashboardActivity(account.id, prevFrom, prevTo),
    getListings(account.id, { activeOnly: true, limit: 500 }),
  ]);

  const activity = fillDays(activityRows, range.from, range.days);
  const prevActivity = fillDays(prevRows, prevFrom, range.days);
  const periodLeads = sum(activity, "enquiries");
  const prevLeads = sum(prevActivity, "enquiries");
  const periodDeals = sum(activity, "deals");
  const prevDeals = sum(prevActivity, "deals");

  // Available = active and not sold / rented / unpublished (same rule as the KPI query).
  const inventory = listings
    .filter((l) => !["sold", "rented", "unpublished"].includes(l.availability))
    .map((l) => ({
      bhk: l.bhk == null ? null : Number(l.bhk),
      locality: l.locality,
      city: l.city,
      price: Number(l.price || 0),
      property_type: l.property_type,
      listing_type: l.listing_type,
      category: l.category,
    }));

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
  const nextVisit = upcoming[0];
  const now = Date.now();

  const firstName = (user.name || "").split(" ")[0] || "there";
  const rangeText =
    range.key === "custom"
      ? range.from === range.to
        ? `on ${fmtDay(range.from)}`
        : `from ${fmtDay(range.from)} to ${fmtDay(range.to)}`
      : `in the last ${range.days} days`;
  const tomorrow = addDays(today, 1);

  const leadDelta = pctChange(periodLeads, prevLeads);
  const dealDelta = pctChange(periodDeals, prevDeals);

  const stats = [
    {
      label: "New enquiries",
      icon: UserPlus,
      href: "/portal/leads",
      value: periodLeads,
      delta: prevLeads || periodLeads ? leadDelta : null,
      context: "vs previous period",
      spark: activity.map((d) => d.enquiries),
    },
    {
      label: "Follow-ups to do",
      icon: ListChecks,
      href: "/portal/leads?status=follow_up_required",
      value: followUpRequired,
      context:
        newUncontacted.length > 0
          ? `${plural(newUncontacted.length, "new enquiry", "new enquiries")} not contacted yet`
          : followUpRequired > 0
            ? "Customers waiting to hear from you"
            : "You're all caught up",
    },
    {
      label: "Upcoming property visits",
      icon: CalendarDays,
      href: "/portal/visits",
      value: kpis.visits_scheduled,
      context: nextVisit
        ? `Next: ${istParts(nextVisit.scheduled_at).key === today ? "Today" : istParts(nextVisit.scheduled_at).date}, ${istParts(nextVisit.scheduled_at).time}`
        : "No visits booked yet",
    },
    {
      label: "Deals closed",
      icon: Handshake,
      href: "/portal/leads?status=converted",
      value: periodDeals,
      delta: prevDeals || periodDeals ? dealDelta : null,
      context: "vs previous period",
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
            {plural(periodLeads, "new enquiry", "new enquiries")} {rangeText} for{" "}
            {profile?.business_name || account.slug}
            {followUpRequired > 0 ? `, ${followUpRequired} waiting for a follow-up` : ""}.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <RangePicker
            presets={RANGES.map((r) => ({ key: r.key, label: r.label }))}
            active={range.key}
            from={range.from}
            to={range.to}
            today={today}
          />
          <Button asChild>
            <Link href="/portal/leads">Open leads</Link>
          </Button>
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
              { label: "Follow-ups to do", count: followUpLeads.length, href: "/portal/leads?status=follow_up_required" },
              { label: "Not contacted yet", count: newUncontacted.length, href: "/portal/leads?status=new" },
              { label: "Callbacks to make", count: callbacks.length, href: "/portal/callbacks" },
            ].map((s) => (
              <Link
                key={s.label}
                href={s.href}
                className="group flex min-w-0 flex-col items-start gap-0.5 px-4 py-2.5 sm:flex-row sm:items-center sm:gap-2 transition-colors hover:bg-accent focus-visible:bg-accent focus-visible:outline-none sm:px-5"
              >
                <span
                  className={cn(
                    "font-semibold tabular-nums",
                    s.count > 0 ? "text-foreground" : "text-muted-foreground",
                  )}
                >
                  {s.count}
                </span>
                <span className="text-xs text-muted-foreground group-hover:text-foreground sm:truncate sm:text-[13px]">{s.label}</span>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      <div className="kpi-grid">
        {stats.map((s) => {
          const Icon = s.icon;
          return (
            <Link
              key={s.label}
              href={s.href}
              className="group rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Card className="h-full px-5 py-4 transition-colors group-hover:border-[color:color-mix(in_oklab,var(--primary)_30%,var(--border))]">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[13px] font-medium leading-[18px] text-muted-foreground">{s.label}</p>
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-muted text-muted-foreground transition-colors group-hover:bg-brand-soft group-hover:text-brand-soft-foreground">
                    <Icon className="h-4 w-4" strokeWidth={1.75} aria-hidden />
                  </span>
                </div>
                <p className="tabular mt-2 text-[28px] font-semibold leading-[34px] tracking-tight">
                  {s.value.toLocaleString("en-IN")}
                </p>
                <div className="mt-2 flex min-h-6 items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span className="line-clamp-2 min-w-0 sm:truncate">
                    {"delta" in s && s.delta != null ? (
                      <span
                        className={cn(
                          "tabular mr-1 inline-flex items-center gap-0.5 font-medium",
                          s.delta >= 0 ? "text-success" : "text-destructive",
                        )}
                      >
                        {s.delta >= 0 ? (
                          <ArrowUpRight className="h-3 w-3" aria-hidden />
                        ) : (
                          <ArrowDownRight className="h-3 w-3" aria-hidden />
                        )}
                        {Math.abs(s.delta)}%
                      </span>
                    ) : null}
                    {"delta" in s && s.delta == null ? "No activity in either period" : s.context}
                  </span>
                  {"spark" in s && s.spark ? (
                    <span className="hidden sm:block">
                      <Sparkline values={s.spark} />
                    </span>
                  ) : null}
                </div>
              </Card>
            </Link>
          );
        })}
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader className="flex-row items-start justify-between gap-3">
            <div>
              <CardTitle>Activity overview</CardTitle>
              <CardDescription>
                What happened with your customers {rangeText}. Tap a number to hide or show its line.
              </CardDescription>
            </div>
          </CardHeader>
          <div className="px-5 pb-5 pt-4">
            <ActivityChart data={activity} />
          </div>
        </Card>

        <InventoryCard items={inventory} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="flex flex-col">
          <CardHeader className="flex-row items-start justify-between gap-3 pb-3">
            <div>
              <CardTitle>Upcoming property visits</CardTitle>
              <CardDescription>
                {kpis.visits_scheduled > 0 ? plural(kpis.visits_scheduled, "visit booked", "visits booked") : "Nothing booked yet"}
              </CardDescription>
            </div>
            <Link href="/portal/visits" className="text-[13px] font-medium text-primary hover:underline">
              View all
            </Link>
          </CardHeader>
          {upcoming.length === 0 ? (
            <EmptyState icon={CalendarDays} title="No upcoming visits" text="Visits you book for customers will show up here." />
          ) : (
            <ul className="divide-y divide-border border-t border-border">
              {upcoming.map((v) => {
                const t = istParts(v.scheduled_at);
                const when = t.key === today ? "Today" : t.key === tomorrow ? "Tomorrow" : null;
                const leadId = (v as { lead_id?: string | null }).lead_id;
                return (
                  <li key={v.id} className="relative flex h-16 items-center gap-3 px-5 transition-colors hover:bg-accent">
                    <span className="flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded-md bg-brand-soft text-brand-soft-foreground">
                      <span className="text-[10px] font-semibold leading-3 tracking-wide">{t.month}</span>
                      <span className="tabular text-[15px] font-semibold leading-5">{t.day}</span>
                    </span>
                    <div className="min-w-0 flex-1">
                      <Link
                        href={leadId ? `/portal/leads/${leadId}` : "/portal/visits"}
                        className="block truncate text-sm font-medium after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-ring"
                      >
                        {v.customer_name}
                      </Link>
                      <p className="flex min-w-0 items-center gap-1 text-xs text-muted-foreground">
                        <span className="tabular shrink-0">
                          {t.weekday}, {t.time}
                        </span>
                        <span aria-hidden>·</span>
                        <span className="truncate">{v.listing_title || "General visit"}</span>
                      </p>
                    </div>
                    <Badge tone={when === "Today" ? "brand" : "outline"} className="shrink-0">
                      {when ?? "Upcoming"}
                    </Badge>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <Card className="flex flex-col">
          <CardHeader className="flex-row items-start justify-between gap-3 pb-3">
            <div>
              <CardTitle>Callbacks to make</CardTitle>
              <CardDescription>
                {callbacks.length > 0 ? plural(callbacks.length, "customer asked you to call", "customers asked you to call") : "No one is waiting for a call"}
              </CardDescription>
            </div>
            <Link href="/portal/callbacks" className="text-[13px] font-medium text-primary hover:underline">
              Manage
            </Link>
          </CardHeader>
          {callbacks.length === 0 ? (
            <EmptyState icon={PhoneCall} title="No pending callbacks" text="Call-back requests from your website and WhatsApp land here." />
          ) : (
            <ul className="divide-y divide-border border-t border-border">
              {callbacks.slice(0, 4).map((c) => {
                const overdue = !!c.preferred_at && new Date(c.preferred_at).getTime() < now;
                const due = c.preferred_at ? istParts(c.preferred_at) : null;
                const leadId = (c as { lead_id?: string | null }).lead_id;
                return (
                  <li key={c.id} className="relative flex h-16 items-center gap-3 px-5 transition-colors hover:bg-accent">
                    <span
                      className={cn(
                        "grid h-10 w-10 shrink-0 place-items-center rounded-md",
                        overdue ? "bg-warning-soft text-warning" : "bg-muted text-muted-foreground",
                      )}
                    >
                      <PhoneCall className="h-4 w-4" strokeWidth={1.75} aria-hidden />
                    </span>
                    <div className="min-w-0 flex-1">
                      <Link
                        href={leadId ? `/portal/leads/${leadId}` : "/portal/callbacks"}
                        className="block truncate text-sm font-medium after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-ring"
                      >
                        {c.customer_name}
                      </Link>
                      <p className="flex min-w-0 items-center gap-1 text-xs text-muted-foreground">
                        <span className="tabular shrink-0">{c.phone}</span>
                        <span aria-hidden>·</span>
                        <span className="truncate">
                          {due ? `${due.key === today ? "Today" : due.date}, ${due.time}` : "As soon as possible"}
                        </span>
                      </p>
                    </div>
                    <Badge tone={overdue ? "warning" : "default"} className="shrink-0">
                      {overdue ? "Overdue" : "Pending"}
                    </Badge>
                    <Button asChild variant="outline" size="icon" className="relative z-10 h-8 w-8 shrink-0">
                      <a href={`tel:${c.phone}`} aria-label={`Call ${c.customer_name}`}>
                        <Phone strokeWidth={1.75} aria-hidden />
                      </a>
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>

      <Card>
        <CardHeader className="flex-row items-start justify-between gap-3 pb-4">
          <div>
            <CardTitle>Recent enquiries</CardTitle>
            <CardDescription>Open enquiries, newest first</CardDescription>
          </div>
          <Link href="/portal/leads" className="text-[13px] font-medium text-primary hover:underline">
            View all
          </Link>
        </CardHeader>
        {topLeads.length === 0 ? (
          <EmptyState icon={UserPlus} title="No open enquiries" text="New enquiries from your website, WhatsApp and portals will appear here." />
        ) : (
          <div className="table-wrap border-t border-border">
            <table className="data-table">
              <thead>
                <tr>
                  <th className="!pl-5">Customer</th>
                  <th className="hidden md:table-cell">Looking for</th>
                  <th>Stage</th>
                  <th className="hidden !pr-5 !text-right sm:table-cell">Received</th>
                </tr>
              </thead>
              <tbody>
                {topLeads.map((l) => (
                  <tr key={l.id} className="relative cursor-pointer">
                    <td className="!h-14 !pl-5">
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-brand-soft text-[11px] font-semibold text-brand-soft-foreground">
                          {initials(l.name)}
                        </span>
                        <span className="min-w-0">
                          <Link
                            href={`/portal/leads/${l.id}`}
                            className="block truncate text-sm font-medium text-foreground after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-ring"
                          >
                            {l.name}
                          </Link>
                          <span className="tabular block text-xs text-muted-foreground">{l.mobile}</span>
                        </span>
                      </div>
                    </td>
                    <td className="hidden md:table-cell">
                      <span className="block text-sm">{l.interested_type ? capitalize(l.interested_type) : "Any property"}</span>
                      <span className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground">
                        <span className="tabular">{l.budget_max ? `Up to ${inrCompact(Number(l.budget_max))}` : "Budget not set"}</span>
                        {l.preferred_location ? (
                          <span className="inline-flex min-w-0 items-center gap-0.5">
                            <MapPin className="h-3 w-3 shrink-0" strokeWidth={1.75} aria-hidden />
                            <span className="truncate">{l.preferred_location}</span>
                          </span>
                        ) : null}
                      </span>
                    </td>
                    <td className="!pr-5 sm:!pr-4">
                      <Badge tone={LEAD_STATUS_TONE[l.status] ?? "default"}>{LEAD_STATUS_LABEL[l.status] ?? l.status}</Badge>
                    </td>
                    <td className="tabular hidden !pr-5 whitespace-nowrap text-right text-muted-foreground sm:table-cell">
                      <time dateTime={new Date(l.created_at).toISOString()} title={istParts(l.created_at).date}>
                        {relativeTime(l.created_at)}
                      </time>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

function EmptyState({
  icon: Icon,
  title,
  text,
}: {
  icon: React.ComponentType<{ className?: string; strokeWidth?: number; "aria-hidden"?: boolean }>;
  title: string;
  text: string;
}) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center border-t border-border px-5 py-8 text-center">
      <span className="grid h-9 w-9 place-items-center rounded-md bg-muted text-muted-foreground">
        <Icon className="h-4 w-4" strokeWidth={1.75} aria-hidden />
      </span>
      <p className="mt-3 text-sm font-medium">{title}</p>
      <p className="mt-1 max-w-xs text-[13px] text-muted-foreground">{text}</p>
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
