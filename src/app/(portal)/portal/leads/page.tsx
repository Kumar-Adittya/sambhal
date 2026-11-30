import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { ListFilters, ListPagination } from "@/components/portal/list-toolbar";
import {
  PersonCell,
  ScoreBar,
  TemperatureBadge,
} from "@/components/portal/lead-cells";
import { ensurePortalDemoLeads } from "@/lib/integrations/portals/demo-leads";
import { getPortalLeadAnalytics } from "@/lib/integrations/portals/lead-analytics";
import { ensureAssignmentRule } from "@/lib/integrations/portals/lead-assignment";
import { PORTAL_CODES } from "@/lib/integrations/portals/types";
import {
  buildQuery,
  matchesQuery,
  paginate,
  parsePage,
  spGet,
} from "@/lib/list-query";
import { getLeads } from "@/lib/queries";
import { getDealerContext } from "@/lib/session";
import {
  LEAD_STATUS_LABEL,
  LEAD_STATUS_TONE,
  inrCompact,
  plural,
  relativeTime,
  sourceLabel,
} from "@/lib/ui-format";
import { cn } from "@/lib/utils";

const CLOSED = new Set(["converted", "lost"]);
const PORTAL_SOURCES = new Set<string>(PORTAL_CODES);

export default async function LeadsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const status = spGet(sp, "status", "all");
  const score = spGet(sp, "score", "all");
  const source = spGet(sp, "source", "all");
  const q = spGet(sp, "q");
  const { page, pageSize } = parsePage(sp);
  const { account } = await getDealerContext();

  // After ensureSeeded (via session/queries), seed DEMO portal samples once.
  await ensurePortalDemoLeads(account.slug);

  const [all, analytics, assignmentRule] = await Promise.all([
    getLeads(account.id),
    getPortalLeadAnalytics(account.id),
    ensureAssignmentRule(account.id),
  ]);
  const filtered = all
    .filter((l) => {
      if (status !== "all" && l.status !== status) return false;
      if (score !== "all" && l.score_label !== score) return false;
      if (source !== "all" && l.source !== source) return false;
      return matchesQuery(
        [l.name, l.mobile, l.preferred_location, l.email, l.external_lead_id],
        q,
      );
    })
    .sort((a, b) => {
      const closed =
        Number(CLOSED.has(a.status)) - Number(CLOSED.has(b.status));
      return closed !== 0 ? closed : b.score - a.score;
    });
  const pageData = paginate(filtered, page, pageSize);
  const sources = Array.from(
    new Set([
      ...PORTAL_CODES,
      ...all.map((l) => l.source).filter(Boolean),
    ]),
  ).sort();

  const open = all.filter((l) => !CLOSED.has(l.status));
  const hot = all.filter((l) => l.score_label === "hot");
  const fresh = all.filter((l) => l.status === "new");
  const pipelineValue = open.reduce((s, l) => s + Number(l.budget_max || 0), 0);

  const views = [
    { label: "All", count: all.length, patch: { status: null, score: null } },
    { label: "Hot", count: hot.length, patch: { status: null, score: "hot" } },
    {
      label: "New",
      count: fresh.length,
      patch: { status: "new", score: null },
    },
    {
      label: "Visit booked",
      count: all.filter((l) => l.status === "site_visit_scheduled").length,
      patch: { status: "site_visit_scheduled", score: null },
    },
    {
      label: "Negotiation",
      count: all.filter((l) => l.status === "negotiation").length,
      patch: { status: "negotiation", score: null },
    },
    {
      label: "Converted",
      count: all.filter((l) => l.status === "converted").length,
      patch: { status: "converted", score: null },
    },
  ];
  const isActiveView = (patch: {
    status: string | null;
    score: string | null;
  }) => (patch.status ?? "all") === status && (patch.score ?? "all") === score;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold leading-8 tracking-tight">
            Leads
          </h1>
          <p className="mt-1 text-muted-foreground">
            {plural(open.length, "open lead", "open leads")} worth{" "}
            {inrCompact(pipelineValue)} · {hot.length} hot ·{" "}
            {plural(
              fresh.length,
              "waiting for first contact",
              "waiting for first contact",
            )}
          </p>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Portal enquiries</p>
          <p className="mt-1 text-2xl font-semibold tabular">
            {analytics.portal_summary.total}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {analytics.portal_summary.conversion_rate}% converted ·{" "}
            {analytics.portal_summary.duplicates} duplicates
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">New vs contacted</p>
          <p className="mt-1 text-2xl font-semibold tabular">
            {analytics.portal_summary.new_count}
            <span className="text-base font-normal text-muted-foreground">
              {" "}
              / {analytics.portal_summary.contacted}
            </span>
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Assignment · {assignmentRule.strategy.replaceAll("_", " ")}
          </p>
        </Card>
        <Card className="p-4 sm:col-span-2">
          <p className="text-xs text-muted-foreground">Leads by portal</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {PORTAL_CODES.map((code) => {
              const row = analytics.by_source.find((s) => s.source === code);
              const count = row?.count ?? 0;
              return (
                <Link
                  key={code}
                  href={`/portal/leads${buildQuery(sp, { source: code, page: null })}`}
                  className={cn(
                    "rounded-md border border-border px-2.5 py-1 text-sm transition-colors hover:bg-accent",
                    source === code && "border-primary bg-brand-soft",
                  )}
                >
                  {sourceLabel(code)}
                  <span className="ml-1.5 tabular text-muted-foreground">{count}</span>
                </Link>
              );
            })}
          </div>
        </Card>
      </div>

      {(analytics.by_agent.length > 0 || analytics.by_property.length > 0) && (
        <div className="grid gap-3 lg:grid-cols-2">
          <Card className="p-4">
            <p className="text-xs font-medium text-muted-foreground">By agent</p>
            <ul className="mt-2 space-y-1.5 text-sm">
              {analytics.by_agent.slice(0, 5).map((a) => (
                <li key={a.user_id || "unassigned"} className="flex justify-between gap-2">
                  <span>{a.name || "Unassigned"}</span>
                  <span className="tabular text-muted-foreground">
                    {a.count} · {a.conversion_rate}%
                  </span>
                </li>
              ))}
              {analytics.by_agent.length === 0 ? (
                <li className="text-muted-foreground">No assignments yet</li>
              ) : null}
            </ul>
          </Card>
          <Card className="p-4">
            <p className="text-xs font-medium text-muted-foreground">By property</p>
            <ul className="mt-2 space-y-1.5 text-sm">
              {analytics.by_property.slice(0, 5).map((p) => (
                <li
                  key={p.listing_id || "none"}
                  className="flex justify-between gap-2"
                >
                  <span className="truncate">
                    {p.property_code
                      ? `${p.property_code} · ${p.title || ""}`
                      : "Unlinked enquiry"}
                  </span>
                  <span className="tabular text-muted-foreground">{p.count}</span>
                </li>
              ))}
              {analytics.by_property.length === 0 ? (
                <li className="text-muted-foreground">No portal-linked properties yet</li>
              ) : null}
            </ul>
          </Card>
        </div>
      )}

      <div className="flex flex-col gap-3">
        <nav
          aria-label="Saved views"
          className="-mx-1 flex gap-1 overflow-x-auto border-b border-border px-1"
        >
          {views.map((v) => {
            const active = isActiveView(v.patch);
            return (
              <Link
                key={v.label}
                href={`/portal/leads${buildQuery(sp, { ...v.patch, page: null })}`}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "-mb-px inline-flex h-9 shrink-0 items-center gap-1.5 border-b-2 px-2.5 text-sm transition-colors",
                  active
                    ? "border-primary font-medium text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground",
                )}
              >
                {v.label}
                <span
                  className={cn(
                    "tabular rounded-sm px-1.5 text-xs",
                    active
                      ? "bg-brand-soft text-brand-soft-foreground"
                      : "bg-muted text-muted-foreground",
                  )}
                >
                  {v.count}
                </span>
              </Link>
            );
          })}
        </nav>

        <ListFilters
          action="/portal/leads"
          searchParams={sp}
          searchPlaceholder="Search name, mobile, locality, external id"
          filters={[
            {
              name: "status",
              label: "Stage",
              options: [
                { value: "all", label: "Any stage" },
                ...Object.entries(LEAD_STATUS_LABEL).map(([value, label]) => ({
                  value,
                  label,
                })),
              ],
            },
            {
              name: "score",
              label: "Temperature",
              options: [
                { value: "all", label: "Any temperature" },
                { value: "hot", label: "Hot" },
                { value: "warm", label: "Warm" },
                { value: "cold", label: "Cold" },
              ],
            },
            {
              name: "source",
              label: "Source",
              options: [
                { value: "all", label: "Any source" },
                ...sources.map((s) => ({ value: s, label: sourceLabel(s) })),
              ],
            },
          ]}
        />
      </div>

      <Card className="overflow-hidden">
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Lead</th>
                <th>Temperature</th>
                <th>Score</th>
                <th>Requirement</th>
                <th>Stage</th>
                <th>Source</th>
                <th>Agent</th>
                <th className="!text-right">Created</th>
                <th aria-label="Open" />
              </tr>
            </thead>
            <tbody>
              {pageData.rows.map((l) => (
                <tr key={l.id} className="group">
                  <td className="min-w-[200px]">
                    <PersonCell
                      name={l.name}
                      meta={l.mobile}
                      href={`/portal/leads/${l.id}`}
                    />
                    {l.external_lead_id ? (
                      <p className="mt-1 text-xs text-muted-foreground">
                        Ext · {l.external_lead_id}
                      </p>
                    ) : null}
                    {l.duplicate_of ? (
                      <Badge tone="warning" className="mt-1">
                        Duplicate enquiry
                      </Badge>
                    ) : null}
                  </td>
                  <td>
                    <TemperatureBadge label={l.score_label} />
                  </td>
                  <td>
                    <ScoreBar score={l.score} label={l.score_label} />
                  </td>
                  <td className="min-w-[160px]">
                    <span className="block capitalize">
                      {l.interested_type || "Any type"}
                      {l.budget_max
                        ? ` · ${inrCompact(Number(l.budget_max))}`
                        : ""}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {l.preferred_location || "No locality"}
                    </span>
                  </td>
                  <td>
                    <Badge tone={LEAD_STATUS_TONE[l.status] ?? "default"}>
                      {LEAD_STATUS_LABEL[l.status] ?? l.status}
                    </Badge>
                  </td>
                  <td className="whitespace-nowrap text-muted-foreground">
                    <span className={cn(PORTAL_SOURCES.has(l.source) && "font-medium text-foreground")}>
                      {sourceLabel(l.source)}
                    </span>
                  </td>
                  <td className="whitespace-nowrap text-muted-foreground">
                    {l.assignee_name || "—"}
                  </td>
                  <td className="tabular whitespace-nowrap text-right text-muted-foreground">
                    {relativeTime(l.created_at)}
                  </td>
                  <td className="w-10 !pl-0">
                    <Link
                      href={`/portal/leads/${l.id}`}
                      aria-label={`Open ${l.name}`}
                      className="grid h-8 w-8 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                    >
                      <ChevronRight className="h-4 w-4" strokeWidth={1.75} />
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <ListPagination
          inset
          pathname="/portal/leads"
          searchParams={sp}
          page={pageData.page}
          totalPages={pageData.totalPages}
          total={pageData.total}
          from={pageData.from}
          to={pageData.to}
        />
      </Card>
    </div>
  );
}
