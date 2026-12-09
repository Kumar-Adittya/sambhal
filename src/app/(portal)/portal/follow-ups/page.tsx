import Link from "next/link";
import {
  AlarmClock,
  Building2,
  CalendarCheck,
  CalendarClock,
  ClipboardCheck,
  Hourglass,
  PartyPopper,
  PhoneIncoming,
  UserPlus,
  Users,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { QueueActions, QueueToast, type ActionTarget } from "@/components/follow-ups/queue-actions";
import { getDealerContext } from "@/lib/session";
import { getAccountAgents } from "@/lib/queries";
import { getFollowUpQueue } from "@/lib/leads/followup-recommendations";
import {
  humanDuration,
  istWhen,
  isContactTask,
  summarizeQueue,
  type QueueGroup,
  type QueueItem,
  type QueueTask,
  type QueueTaskKind,
} from "@/lib/leads/followup-queue";
import { LEAD_STATUS_LABEL, LEAD_STATUS_TONE, plural, sourceLabel } from "@/lib/ui-format";
import { cn, isFictionalPhone, whatsappLink } from "@/lib/utils";

export const dynamic = "force-dynamic";

type SP = Record<string, string | string[] | undefined>;

const GROUPS: { key: QueueGroup; title: string; short: string; hint: string; empty: string }[] = [
  {
    key: "now",
    title: "Needs attention now",
    short: "Now",
    hint: "Overdue callbacks and follow-ups, new enquiries nobody has called, visits without a result",
    empty: "Nothing overdue.",
  },
  { key: "today", title: "Due today", short: "Today", hint: "Due later today, plus warm leads that have gone quiet", empty: "Nothing else due today." },
  { key: "upcoming", title: "Coming up", short: "Coming up", hint: "Next 3 days", empty: "Nothing planned for the next 3 days." },
];

const GROUP_STYLE: Record<QueueGroup, { bar: string; text: string; soft: string }> = {
  now: { bar: "bg-destructive", text: "text-destructive", soft: "bg-destructive-soft" },
  today: { bar: "bg-warning", text: "text-warning", soft: "bg-warning-soft" },
  upcoming: { bar: "bg-border", text: "text-muted-foreground", soft: "bg-muted" },
};

const KIND_ICON: Record<QueueTaskKind, typeof AlarmClock> = {
  callback: PhoneIncoming,
  follow_up: AlarmClock,
  new_enquiry: UserPlus,
  gone_quiet: Hourglass,
  awaiting_reply: Hourglass,
  visit_confirm: CalendarCheck,
  visit_result: ClipboardCheck,
};

const TYPES = [
  { key: "all", label: "All" },
  { key: "calls", label: "Calls & callbacks" },
  { key: "visits", label: "Site visits" },
  { key: "new", label: "New enquiries" },
] as const;
type TypeKey = (typeof TYPES)[number]["key"];

function tasksOf(it: QueueItem) {
  return [it.primary, ...it.covers, ...it.also];
}

function matchesType(it: QueueItem, type: TypeKey) {
  if (type === "all") return true;
  if (type === "visits") return tasksOf(it).some((t) => t.kind === "visit_confirm" || t.kind === "visit_result");
  if (type === "new") return tasksOf(it).some((t) => t.kind === "new_enquiry");
  return isContactTask(it.primary);
}

function first(v: string | string[] | undefined) {
  return Array.isArray(v) ? v[0] : v;
}

function href(sp: { view?: string; type?: string }) {
  const q = new URLSearchParams();
  if (sp.view) q.set("view", sp.view);
  if (sp.type && sp.type !== "all") q.set("type", sp.type);
  const s = q.toString();
  return `/portal/follow-ups${s ? `?${s}` : ""}`;
}

function toTarget(it: QueueItem): ActionTarget {
  const all = tasksOf(it);
  const visitTask = all.find((t) => t.kind === "visit_result") ?? all.find((t) => t.kind === "visit_confirm");
  const callbackIds = all.filter((t) => t.kind === "callback" && t.ref_id).map((t) => t.ref_id!) ;
  const phone = it.phone?.replace(/[^\d+]/g, "") || null;
  const wa = it.whatsapp || it.phone;
  return {
    name: it.name,
    leadId: it.lead_id,
    status: it.status,
    phone: phone ? (phone.startsWith("+") ? phone : `+${phone.length === 10 ? `91${phone}` : phone}`) : null,
    whatsappHref: wa ? whatsappLink(wa, `Hi ${it.name}, following up on your property enquiry.`) : null,
    demoPhone: isFictionalPhone(wa),
    callbackIds,
    visit: visitTask?.ref_id
      ? {
          id: visitTask.ref_id,
          when: visitTask.due_at ? istWhen(new Date(visitTask.due_at), new Date()) : "",
          needsResult: visitTask.kind === "visit_result",
          listingId: it.property?.id ?? null,
        }
      : null,
    listingId: it.property?.id ?? null,
    primary:
      it.primary.kind === "visit_result"
        ? "visit_result"
        : it.primary.kind === "visit_confirm"
          ? "confirm_visit"
          : "call",
  };
}

function TaskLine({ task, label }: { task: QueueTask; label: string }) {
  const Icon = KIND_ICON[task.kind];
  return (
    <li className="flex items-start gap-1.5">
      <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
      <span>
        {label ? <span className="font-medium text-foreground">{label} </span> : null}
        {task.reason}
        {task.detail ? <span> · {task.detail}</span> : null}
      </span>
    </li>
  );
}

function QueueRow({ it, now }: { it: QueueItem; now: Date }) {
  const style = GROUP_STYLE[it.group];
  const Icon = KIND_ICON[it.primary.kind];
  const statusLabel = it.status ? (LEAD_STATUS_LABEL[it.status] ?? it.status.replaceAll("_", " ")) : null;
  const propertyLine = it.property
    ? [it.property.code, it.property.title].filter(Boolean).join(" · ")
    : it.primary.detail && it.primary.kind.startsWith("visit")
      ? it.primary.detail
      : null;
  const lastContact = it.last_contact_at
    ? `Last contact ${humanDuration(now.getTime() - Date.parse(it.last_contact_at))} ago`
    : it.lead_id
      ? "No contact logged yet"
      : null;

  return (
    <li className="relative grid gap-3 py-4 pl-5 pr-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start sm:gap-6">
      <span className={cn("absolute inset-y-3 left-0 w-1 rounded-r", style.bar)} aria-hidden />
      <div className="flex min-w-0 gap-3">
        <span className={cn("mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-full", style.soft, style.text)} aria-hidden>
          <Icon className="h-4 w-4" />
        </span>
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            {it.lead_id ? (
              <Link
                href={`/portal/leads/${it.lead_id}`}
                className="text-[15px] font-semibold leading-5 text-foreground hover:text-primary hover:underline"
              >
                {it.name}
              </Link>
            ) : (
              <span className="text-[15px] font-semibold leading-5 text-foreground">{it.name}</span>
            )}
            {statusLabel ? <Badge tone={LEAD_STATUS_TONE[it.status!] ?? "default"}>{statusLabel}</Badge> : null}
            {!it.lead_id ? <Badge tone="outline">Not linked to a lead</Badge> : null}
          </div>
          <p className={cn("text-sm font-medium leading-5", it.group === "upcoming" ? "text-foreground" : style.text)}>
            {it.primary.reason}
          </p>
          {it.primary.kind === "callback" && it.primary.detail ? (
            <p className="text-[13px] leading-5 text-muted-foreground">“{it.primary.detail}”</p>
          ) : null}
          {propertyLine || it.requirement ? (
            <p className="flex items-start gap-1.5 text-[13px] leading-5 text-muted-foreground">
              <Building2 className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
              <span className="min-w-0">
                {propertyLine ? <span className="text-foreground">{propertyLine}</span> : null}
                {propertyLine && it.requirement ? " · " : null}
                {it.requirement ? `Wants: ${it.requirement}` : null}
              </span>
            </p>
          ) : null}
          <p className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs leading-5 text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <Users className="h-3 w-3" aria-hidden />
              {it.agent_name ?? "Unassigned"}
            </span>
            {it.source ? <span>From {sourceLabel(it.source)}</span> : null}
            {lastContact ? <span>{lastContact}</span> : null}
          </p>
          {it.covers.length || it.also.length ? (
            <ul className="mt-1.5 space-y-1 rounded-md bg-muted/60 px-2.5 py-1.5 text-xs leading-5 text-muted-foreground">
              {it.covers.length ? (
                <li className="font-medium text-foreground">Same call also covers</li>
              ) : null}
              {it.covers.map((t) => (
                <TaskLine key={`c-${t.kind}-${t.ref_id ?? ""}`} task={t} label="" />
              ))}
              {it.also.map((t) => (
                <TaskLine key={`a-${t.kind}-${t.ref_id ?? ""}`} task={t} label="Also:" />
              ))}
            </ul>
          ) : null}
        </div>
      </div>
      <div className="pl-12 sm:pl-0">
        <QueueActions target={toTarget(it)} />
      </div>
    </li>
  );
}

export default async function FollowUpsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const { account, user } = await getDealerContext();
  const now = new Date();
  const [items, agents] = await Promise.all([getFollowUpQueue(account.id, now), getAccountAgents(account.id)]);

  const mineCount = items.filter((i) => i.agent_id === user.id).length;
  const requestedView = first(sp.view);
  const view = requestedView || (mineCount > 0 ? "me" : "all");
  const type = (TYPES.find((t) => t.key === first(sp.type))?.key ?? "all") as TypeKey;

  const inView = items.filter((it) =>
    view === "me"
      ? it.agent_id === user.id
      : view === "unassigned"
        ? !it.agent_id
        : view === "all"
          ? true
          : it.agent_id === view,
  );
  const shown = inView.filter((it) => matchesType(it, type));
  const summary = summarizeQueue(inView);
  const team = summarizeQueue(items);
  const viewAgent = agents.find((a) => a.id === view);
  const viewLabel =
    view === "me" ? "your" : view === "all" ? "the team's" : view === "unassigned" ? "unassigned" : `${viewAgent?.name ?? "this agent"}'s`;
  const nextUp = inView.find((i) => i.group === "upcoming");
  const activeCount = summary.now + summary.today;

  const viewChips = [
    { key: "me", label: "Mine", count: mineCount },
    { key: "all", label: "Everyone", count: items.length },
    { key: "unassigned", label: "Unassigned", count: items.filter((i) => !i.agent_id).length },
  ];

  return (
    <div className="space-y-6">
      <QueueToast />
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold leading-8 tracking-tight text-foreground">Smart follow-ups</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            Who to call next, why, and what to do. Built from reminders, callback requests, site visits and lead
            status in your CRM. Each lead shows once.
          </p>
        </div>
      </header>

      {/* Big, plain counts — each jumps to its section */}
      <nav aria-label="Queue sections" className="grid grid-cols-3 gap-2 sm:gap-3">
        {GROUPS.map((g) => {
          const n = summary[g.key];
          const st = GROUP_STYLE[g.key];
          return (
            <a
              key={g.key}
              href={`#${g.key}`}
              className="group rounded-lg border border-border bg-card px-3 py-3 shadow-xs transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:px-4"
            >
              <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground sm:text-[13px]">
                <span className={cn("h-2 w-2 shrink-0 rounded-full", st.bar)} aria-hidden />
                <span className="sm:hidden">{g.short}</span>
                <span className="hidden sm:inline">{g.title}</span>
              </span>
              <span
                className={cn(
                  "mt-1 block text-2xl font-semibold tabular-nums leading-8 sm:text-3xl",
                  n > 0 && g.key !== "upcoming" ? st.text : "text-foreground",
                )}
              >
                {n}
              </span>
            </a>
          );
        })}
      </nav>

      {/* Queue controls: whose queue + what kind of work. Nothing else. */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Whose follow-ups">
          {viewChips.map((c) => (
            <Link
              key={c.key}
              href={href({ view: c.key, type })}
              aria-current={view === c.key ? "page" : undefined}
              className={cn(
                "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[13px] font-medium transition-colors",
                view === c.key
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card text-foreground hover:bg-accent",
              )}
            >
              {c.label}
              <span className={cn("tabular-nums", view === c.key ? "opacity-80" : "text-muted-foreground")}>{c.count}</span>
            </Link>
          ))}
          {viewAgent ? (
            <span className="inline-flex h-8 items-center gap-1.5 rounded-full border border-primary bg-primary px-3 text-[13px] font-medium text-primary-foreground">
              {viewAgent.name}
              <span className="opacity-80 tabular-nums">{inView.length}</span>
            </span>
          ) : null}
        </div>
        <div className="-mx-1 flex items-center gap-1.5 overflow-x-auto px-1 pb-0.5" role="group" aria-label="Type of work">
          {TYPES.map((t) => (
            <Link
              key={t.key}
              href={href({ view: requestedView || undefined, type: t.key })}
              aria-current={type === t.key ? "page" : undefined}
              className={cn(
                "inline-flex h-8 shrink-0 items-center whitespace-nowrap rounded-md px-2.5 text-[13px] font-medium transition-colors",
                type === t.key ? "bg-secondary text-foreground" : "text-muted-foreground hover:bg-accent hover:text-foreground",
              )}
            >
              {t.label}
            </Link>
          ))}
        </div>
      </div>

      {/* Team workload: only when looking at everyone, and only work that needs doing */}
      {view === "all" && team.byAgent.length > 0 ? (
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-baseline justify-between gap-2 px-4 pt-4">
            <div>
              <h2 className="text-sm font-medium text-foreground">Team workload</h2>
              <p className="text-xs text-muted-foreground">Open follow-up work per agent right now. Tap a name to open their queue.</p>
            </div>
            <Link href="/portal" className="text-xs text-muted-foreground hover:text-foreground hover:underline">
              Trends and results are on the Dashboard
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="mt-3 w-full min-w-[520px] text-sm">
              <thead>
                <tr className="border-y border-border text-left text-xs text-muted-foreground">
                  <th scope="col" className="px-4 py-2 font-medium">Agent</th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">Needs attention now</th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">Due today</th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">Coming up</th>
                  <th scope="col" className="px-4 py-2 text-right font-medium">New, not called</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {team.byAgent.map((r) => (
                  <tr key={r.agent_id ?? "unassigned"} className="hover:bg-accent/50">
                    <td className="px-4 py-2.5">
                      <Link
                        href={href({ view: r.agent_id ?? "unassigned" })}
                        className="font-medium text-foreground hover:text-primary hover:underline"
                      >
                        {r.agent_name}
                      </Link>
                      {r.agent_id === user.id ? <span className="ml-1.5 text-xs text-muted-foreground">(you)</span> : null}
                    </td>
                    <td className={cn("px-3 py-2.5 text-right tabular-nums", r.now > 0 ? "font-semibold text-destructive" : "text-muted-foreground")}>
                      {r.now}
                    </td>
                    <td className={cn("px-3 py-2.5 text-right tabular-nums", r.today > 0 ? "font-medium text-foreground" : "text-muted-foreground")}>
                      {r.today}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-muted-foreground">{r.upcoming}</td>
                    <td className={cn("px-4 py-2.5 text-right tabular-nums", r.newNotContacted > 0 ? "font-medium text-foreground" : "text-muted-foreground")}>
                      {r.newNotContacted}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : null}

      {inView.length === 0 ? (
        <Card className="flex flex-col items-center px-6 py-14 text-center">
          <span className="grid h-12 w-12 place-items-center rounded-full bg-success-soft text-success" aria-hidden>
            <PartyPopper className="h-6 w-6" />
          </span>
          <h2 className="mt-4 text-lg font-semibold text-foreground">All caught up</h2>
          <p className="mt-1 max-w-md text-sm text-muted-foreground">
            No follow-ups in {viewLabel} queue for today or the next 3 days. New enquiries, callback requests and
            reminders you set will appear here as soon as they come in.
          </p>
          {view !== "all" && items.length > 0 ? (
            <Link href={href({ view: "all" })} className="mt-4 text-sm font-medium text-primary hover:underline">
              See the team&apos;s queue ({items.length})
            </Link>
          ) : null}
        </Card>
      ) : (
        <>
          {activeCount === 0 ? (
            <p className="flex items-center gap-2 rounded-lg border border-border bg-success-soft px-4 py-3 text-sm text-success" role="status">
              <PartyPopper className="h-4 w-4" aria-hidden />
              Done for today.
              {nextUp
                ? ` Next up: ${nextUp.name}, ${nextUp.primary.reason.charAt(0).toLowerCase()}${nextUp.primary.reason.slice(1)}.`
                : ""}
            </p>
          ) : null}
          {GROUPS.map((g) => {
            const rows = shown.filter((i) => i.group === g.key);
            const total = summary[g.key];
            if (total === 0 && g.key !== "now") return null;
            return (
              <section key={g.key} id={g.key} aria-labelledby={`${g.key}-title`} className="scroll-mt-20 space-y-2">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                  <h2 id={`${g.key}-title`} className="flex items-center gap-2 text-base font-semibold text-foreground">
                    <span className={cn("h-2 w-2 rounded-full", GROUP_STYLE[g.key].bar)} aria-hidden />
                    {g.title}
                    <span className="text-sm font-normal tabular-nums text-muted-foreground">
                      {type === "all" ? total : `${rows.length} of ${total}`}
                    </span>
                  </h2>
                  <p className="text-xs text-muted-foreground">{g.hint}</p>
                </div>
                {rows.length ? (
                  <Card className="overflow-hidden">
                    <ul className="divide-y divide-border">
                      {rows.map((it) => (
                        <QueueRow key={it.key} it={it} now={now} />
                      ))}
                    </ul>
                  </Card>
                ) : (
                  <p className="rounded-lg border border-dashed border-border px-4 py-4 text-sm text-muted-foreground">
                    {total === 0 ? g.empty : "Nothing of this type here."}
                  </p>
                )}
              </section>
            );
          })}
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <CalendarClock className="h-3.5 w-3.5" aria-hidden />
            Times are India time. {plural(inView.length, "lead", "leads")} in {viewLabel} queue. Need the full list?{" "}
            <Link href="/portal/leads" className="text-primary hover:underline">
              Open Leads
            </Link>
          </p>
        </>
      )}
    </div>
  );
}
