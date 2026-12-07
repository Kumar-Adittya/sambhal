import { CalendarClock, MapPin, Phone } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { ListFilters, ListPagination } from "@/components/portal/list-toolbar";
import { VisitsCalendar } from "@/components/visits/visits-calendar";
import { matchesQuery, paginate, parsePage, spGet } from "@/lib/list-query";
import { getVisits } from "@/lib/queries";
import { getDealerContext } from "@/lib/session";
import { plural } from "@/lib/ui-format";
import { cn, isFictionalPhone } from "@/lib/utils";
import { VisitActions } from "./visit-actions";
import { SettingsShortcut } from "@/components/settings/settings-shortcut";

// Same clock as formatDateTime elsewhere in the app (dealer time, IST).
const TZ = "Asia/Kolkata";

const STATUS: Record<string, { label: string; tone: string }> = {
  scheduled: { label: "Scheduled", tone: "brand" },
  completed: { label: "Completed", tone: "success" },
  cancelled: { label: "Cancelled", tone: "default" },
  no_show: { label: "No-show", tone: "danger" },
};

function toDate(raw: unknown) {
  if (raw instanceof Date) return raw;
  const s = String(raw ?? "");
  return new Date(s.includes("T") ? s : s.replace(" ", "T"));
}

const dayKeyFmt = new Intl.DateTimeFormat("en-CA", {
  timeZone: TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const dayKey = (d: Date) => dayKeyFmt.format(d);

function dayHeading(key: string, todayKey: string, tomorrowKey: string) {
  if (key === todayKey) return "Today";
  if (key === tomorrowKey) return "Tomorrow";
  return new Intl.DateTimeFormat("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "short",
    timeZone: TZ,
  }).format(new Date(`${key}T12:00:00`));
}

const timeFmt = new Intl.DateTimeFormat("en-IN", {
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
  timeZone: TZ,
});

export default async function VisitsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const q = spGet(sp, "q");
  const status = spGet(sp, "status", "all");
  const date = spGet(sp, "date");
  const { page, pageSize } = parsePage(sp);
  const { account } = await getDealerContext();
  const visitsRaw = await getVisits(account.id);

  const now = new Date();
  const todayKey = dayKey(now);
  const tomorrowKey = dayKey(new Date(now.getTime() + 86400000));
  const weekEnd = new Date(now.getTime() + 7 * 86400000);

  const visits = visitsRaw.map((v) => {
    const at = toDate(v.scheduled_at);
    return { ...v, at, scheduled_at: at.toISOString(), key: dayKey(at) };
  });

  // Agenda order: overdue (scheduled but in the past), then upcoming soonest first, then history newest first.
  const rank = (v: (typeof visits)[number]) =>
    v.status === "scheduled" ? (v.at < now ? 0 : 1) : 2;
  const ordered = visits
    .filter((v) => {
      if (status !== "all" && v.status !== status) return false;
      if (date && v.key !== date) return false;
      return matchesQuery(
        [v.customer_name, v.customer_phone, v.listing_title, v.outcome],
        q,
      );
    })
    .sort((a, b) => {
      const r = rank(a) - rank(b);
      if (r !== 0) return r;
      return rank(a) === 2
        ? b.at.getTime() - a.at.getTime()
        : a.at.getTime() - b.at.getTime();
    });
  const pageData = paginate(ordered, page, pageSize);

  const scheduled = visits.filter((v) => v.status === "scheduled");
  const overdue = scheduled.filter((v) => v.at < now);
  const todayCount = scheduled.filter(
    (v) => v.key === todayKey && v.at >= now,
  ).length;
  const weekCount = scheduled.filter(
    (v) => v.at >= now && v.at <= weekEnd,
  ).length;
  const done = visits.filter((v) => v.status === "completed").length;
  const noShow = visits.filter((v) => v.status === "no_show").length;
  const showRate =
    done + noShow > 0 ? Math.round((done / (done + noShow)) * 100) : null;

  // Group the current page under section headings.
  type Row = (typeof pageData.rows)[number];
  const groups: { title: string; tone?: "warning"; rows: Row[] }[] = [];
  for (const v of pageData.rows) {
    const title =
      rank(v) === 0
        ? "Needs an outcome"
        : rank(v) === 1
          ? dayHeading(v.key, todayKey, tomorrowKey)
          : "Earlier visits";
    const last = groups[groups.length - 1];
    if (last && last.title === title) last.rows.push(v);
    else
      groups.push({
        title,
        tone: rank(v) === 0 ? "warning" : undefined,
        rows: [v],
      });
  }

  const tiles = [
    { label: "Today", value: todayCount, hint: "still to come" },
    { label: "Next 7 days", value: weekCount, hint: "scheduled" },
    {
      label: "Needs an outcome",
      value: overdue.length,
      hint: "past, not closed",
      warn: overdue.length > 0,
    },
    {
      label: "Show-up rate",
      value: showRate == null ? "—" : `${showRate}%`,
      hint: `${done} completed, ${noShow} no-show`,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold leading-8 tracking-tight">
          Site visits
        </h1>
        <p className="mt-1 text-muted-foreground">
          {plural(todayCount, "visit", "visits")} left today, {weekCount} this
          week.
          {overdue.length > 0
            ? ` ${plural(overdue.length, "visit needs", "visits need")} an outcome.`
            : ""}
        </p>
      </div>
      <SettingsShortcut section="property" label="Visit settings" />
      </div>

      <div className="kpi-grid">
        {tiles.map((t) => (
          <Card key={t.label} className="px-5 py-4">
            <p className="text-[13px] text-muted-foreground">{t.label}</p>
            <p
              className={cn(
                "tabular mt-1 text-2xl font-semibold tracking-tight",
                t.warn && "text-warning",
              )}
            >
              {t.value}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">{t.hint}</p>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-3">
          <ListFilters
            action="/portal/visits"
            searchParams={sp}
            searchPlaceholder="Search customer, phone, property"
            filters={[
              {
                name: "status",
                label: "Status",
                options: [
                  { value: "all", label: "Any status" },
                  { value: "scheduled", label: "Scheduled" },
                  { value: "completed", label: "Completed" },
                  { value: "cancelled", label: "Cancelled" },
                  { value: "no_show", label: "No-show" },
                ],
              },
            ]}
          />

          <Card className="overflow-hidden">
            {groups.length === 0 ? (
              <div className="flex flex-col items-center gap-2 px-5 py-14 text-center">
                <CalendarClock
                  className="h-6 w-6 text-muted-foreground"
                  strokeWidth={1.5}
                  aria-hidden
                />
                <p className="font-medium">No visits here</p>
                <p className="text-sm text-muted-foreground">
                  {date
                    ? "Nothing is booked on this day."
                    : "Try another filter or clear the search."}
                </p>
              </div>
            ) : (
              groups.map((g) => (
                <section key={g.title} aria-label={g.title}>
                  <h2
                    className={cn(
                      "border-b border-border bg-muted px-5 py-2 text-[13px] font-medium",
                      g.tone === "warning"
                        ? "text-warning"
                        : "text-muted-foreground",
                    )}
                  >
                    {g.title}
                  </h2>
                  <ul className="divide-y divide-border">
                    {g.rows.map((v) => {
                      const st = STATUS[v.status] ?? {
                        label: v.status,
                        tone: "default",
                      };
                      return (
                        <li
                          key={v.id}
                          className="flex flex-wrap items-start gap-x-4 gap-y-2 px-5 py-4 sm:flex-nowrap"
                        >
                          <div className="w-20 shrink-0">
                            <p className="tabular font-semibold">
                              {timeFmt.format(v.at)}
                            </p>
                            {rank(v) !== 1 ? (
                              <p className="text-xs text-muted-foreground">
                                {new Intl.DateTimeFormat("en-IN", {
                                  day: "numeric",
                                  month: "short",
                                  timeZone: TZ,
                                }).format(v.at)}
                              </p>
                            ) : null}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="font-medium">{v.customer_name}</p>
                              <Badge tone={st.tone}>{st.label}</Badge>
                            </div>
                            <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-muted-foreground">
                              <span className="inline-flex min-w-0 items-center gap-1">
                                <MapPin
                                  className="h-3.5 w-3.5 shrink-0"
                                  strokeWidth={1.75}
                                  aria-hidden
                                />
                                <span className="truncate">
                                  {v.listing_title || "General visit"}
                                </span>
                              </span>
                              {isFictionalPhone(v.customer_phone) ? (
                                <span
                                  className="inline-flex items-center gap-1"
                                  title="Demo contact, calling is off for sample numbers"
                                >
                                  <Phone
                                    className="h-3.5 w-3.5"
                                    strokeWidth={1.75}
                                    aria-hidden
                                  />
                                  {v.customer_phone}
                                </span>
                              ) : (
                                <a
                                  href={`tel:${v.customer_phone}`}
                                  className="inline-flex items-center gap-1 hover:text-foreground"
                                >
                                  <Phone
                                    className="h-3.5 w-3.5"
                                    strokeWidth={1.75}
                                    aria-hidden
                                  />
                                  {v.customer_phone}
                                </a>
                              )}
                            </p>
                            {v.outcome || v.notes ? (
                              <p className="mt-1 text-[13px]">
                                {v.outcome ? (
                                  <span className="capitalize">
                                    {v.outcome.replaceAll("_", " ")}
                                  </span>
                                ) : null}
                                {v.outcome && v.notes ? " · " : ""}
                                {v.notes ? (
                                  <span className="text-muted-foreground">
                                    {v.notes}
                                  </span>
                                ) : null}
                              </p>
                            ) : null}
                          </div>
                          {v.status === "scheduled" ? (
                            <div className="w-full sm:w-auto sm:shrink-0">
                              <VisitActions id={v.id} />
                            </div>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ))
            )}
            {pageData.total > 0 ? (
              <ListPagination
                inset
                pathname="/portal/visits"
                searchParams={sp}
                page={pageData.page}
                totalPages={pageData.totalPages}
                total={pageData.total}
                from={pageData.from}
                to={pageData.to}
              />
            ) : null}
          </Card>
        </div>

        <Card className="lg:sticky lg:top-20 lg:self-start">
          <CardContent className="pt-5">
            <VisitsCalendar
              visits={visits.map((v) => {
                const { at, key, ...rest } = v;
                void at;
                void key;
                return rest;
              })}
              selectedDate={date || undefined}
              searchParams={sp}
            />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
