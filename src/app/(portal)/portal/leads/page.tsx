import type { ReactNode } from "react";
import Link from "next/link";
import { Archive, Building2, ChevronRight, SearchX, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { ListPagination } from "@/components/portal/list-toolbar";
import { PersonCell } from "@/components/portal/lead-cells";
import { FilterChip, FilterChipGroup } from "@/components/portal/filter-chips";
import { PageHeader, PageTabs } from "@/components/portal/page-header";
import { EmptyState } from "@/components/portal/page-states";
import { ensurePortalDemoLeads } from "@/lib/integrations/portals/demo-leads";
import { ensureAssignmentRule } from "@/lib/integrations/portals/lead-assignment";
import { PORTAL_CODES } from "@/lib/integrations/portals/types";
import { buildQuery, parsePage, spGet } from "@/lib/list-query";
import {
  LEAD_INSIGHT_FILTERS,
  getAccountAgents,
  getLeadSummary,
  searchLeads,
  type LeadInsightFilter,
} from "@/lib/queries";
import { archiveStaleLostLeads } from "@/lib/leads/manage";
import { LEAD_BREAKDOWNS, getLeadBreakdown, type LeadBreakdown } from "@/lib/leads/insights";
import { AddLeadButton } from "@/components/leads/add-lead-dialog";
import { DeleteForeverButton, ReactivateButton } from "@/components/leads/archived-actions";
import { ImportLeadsButton } from "@/components/leads/import-leads-dialog";
import { LeadInsights } from "@/components/leads/lead-insights";
import { ActiveFilterChips, LeadsToolbar } from "@/components/leads/leads-toolbar";
import { ARCHIVE_AFTER_DAYS } from "@/lib/crm/lead-statuses";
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
import { SettingsShortcut } from "@/components/settings/settings-shortcut";

const PORTAL_SOURCES = new Set<string>(PORTAL_CODES);

const SHOW_LABEL: Record<LeadInsightFilter, string> = {
  open: "Open leads",
  overdue: "Overdue follow-ups",
  visit: "Had a site visit",
  lost: "Lost or not interested",
};

export default async function LeadsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const tab = spGet(sp, "tab") === "insights" ? "insights" : "leads";
  const byRaw = spGet(sp, "by", "agent");
  const by: LeadBreakdown = (LEAD_BREAKDOWNS as readonly string[]).includes(byRaw)
    ? (byRaw as LeadBreakdown)
    : "agent";
  const status = spGet(sp, "status", "all");
  const source = spGet(sp, "source", "all");
  const q = spGet(sp, "q");
  const agent = spGet(sp, "agent", "all");
  const listing = spGet(sp, "listing", "all");
  const from = spGet(sp, "from");
  const to = spGet(sp, "to");
  const showRaw = spGet(sp, "show");
  const show = (LEAD_INSIGHT_FILTERS as readonly string[]).includes(showRaw)
    ? (showRaw as LeadInsightFilter)
    : undefined;
  const archivedView = spGet(sp, "view") === "archived";
  const { page, pageSize } = parsePage(sp);
  const { account } = await getDealerContext();
  const dayOk = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v);
  const fromDay = dayOk(from) ? from : undefined;
  const toDay = dayOk(to) ? to : undefined;

  // DEMO portal samples are only for demo tenants; real accounts skip these checks.
  if (account.is_demo) await ensurePortalDemoLeads(account.slug);
  // The background job archives stale Lost leads hourly; sweep this account
  // too so the list is always right even if the job hasn't run yet.
  await archiveStaleLostLeads({ accountId: account.id }).catch(() => null);

  const summaryP = getLeadSummary(account.id);
  // Keeps the account's default assignment rule in place, as this page always has.
  const ruleP = ensureAssignmentRule(account.id);

  if (tab === "insights") {
    const [summary, rows] = await Promise.all([summaryP, getLeadBreakdown(account.id, by), ruleP]);
    return (
      <div className="space-y-6">
        <LeadsHeader
          subtitle={`How your ${plural(summary.total, "current lead", "current leads")} are spread and how they end up`}
          tab="insights"
        />
        <LeadInsights by={by} rows={rows} />
      </div>
    );
  }

  const [summary, pageData, agents, propertyRows] = await Promise.all([
    summaryP,
    searchLeads(account.id, {
      status: status !== "all" ? status : undefined,
      source: source !== "all" ? source : undefined,
      agent: agent !== "all" ? agent : undefined,
      listing: listing !== "all" ? listing : undefined,
      show,
      q,
      from: fromDay,
      to: toDay,
      archived: archivedView,
      page,
      pageSize,
    }),
    getAccountAgents(account.id),
    getLeadBreakdown(account.id, "property"),
    ruleP,
  ]);
  const sources = Array.from(new Set([...PORTAL_CODES, ...summary.sources])).sort();
  const properties = propertyRows
    .filter((r) => r.key)
    .map((r) => ({
      value: r.key as string,
      label: [r.code, r.label].filter(Boolean).join(" · ") || "Untitled property",
    }));
  const agentOptions = agents.map((a) => ({ value: a.id, label: a.name }));

  const views = [
    { label: "All", count: summary.total, patch: { status: null } },
    { label: "New", count: summary.fresh, patch: { status: "new" } },
    { label: "Follow-up required", count: summary.followUp, patch: { status: "follow_up_required" } },
    { label: "Site visit scheduled", count: summary.siteVisit, patch: { status: "site_visit_scheduled" } },
    { label: "Interested", count: summary.interested, patch: { status: "interested" } },
    { label: "Converted", count: summary.converted, patch: { status: "converted" } },
  ];
  const isActiveView = (patch: { status: string | null }) =>
    !archivedView && (patch.status ?? "all") === status;

  const chips: Array<{ param: string; label: string }> = [];
  if (!archivedView) {
    if (show) chips.push({ param: "show", label: SHOW_LABEL[show] });
    if (agent !== "all")
      chips.push({
        param: "agent",
        label:
          agent === "unassigned"
            ? "Agent: not assigned"
            : `Agent: ${agents.find((a) => a.id === agent)?.name || "this agent"}`,
      });
    if (listing !== "all")
      chips.push({
        param: "listing",
        label:
          listing === "none"
            ? "No property linked"
            : `Property: ${properties.find((p) => p.value === listing)?.label || "this property"}`,
      });
    if (source !== "all") chips.push({ param: "source", label: `Source: ${sourceLabel(source)}` });
    if (fromDay || toDay) {
      chips.push({
        param: fromDay && toDay ? "from" : fromDay ? "from" : "to",
        label:
          fromDay && toDay
            ? `Created ${fromDay} → ${toDay}`
            : fromDay
              ? `Created from ${fromDay}`
              : `Created until ${toDay}`,
      });
    }
  }

  const isFiltered =
    Boolean(q) ||
    status !== "all" ||
    source !== "all" ||
    agent !== "all" ||
    listing !== "all" ||
    Boolean(show) ||
    Boolean(fromDay || toDay);
  const headerCount = archivedView
    ? plural(summary.archived, "archived lead", "archived leads")
    : isFiltered
      ? `${plural(pageData.total, "matching lead", "matching leads")} · ${plural(summary.total, "lead", "leads")} total`
      : plural(summary.total, "lead", "leads");

  return (
    <div className="space-y-5">
      <LeadsHeader
        subtitle={headerCount}
        tab="leads"
        actions={
          <>
            <ImportLeadsButton />
            <AddLeadButton agents={agents.map((a) => ({ id: a.id, name: a.name }))} />
          </>
        }
      />

      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <FilterChipGroup label="Lead stages" className="flex-1">
            {views.map((v) => (
              <FilterChip
                key={v.label}
                href={`/portal/leads${buildQuery(sp, { ...v.patch, view: null, page: null })}`}
                active={isActiveView(v.patch)}
                count={v.count}
              >
                {v.label}
              </FilterChip>
            ))}
          </FilterChipGroup>
          <FilterChip
            href={`/portal/leads${buildQuery(sp, { view: archivedView ? null : "archived", status: null, agent: null, listing: null, show: null, page: null })}`}
            active={archivedView}
            count={summary.archived}
            icon={<Archive className="h-3.5 w-3.5" aria-hidden />}
          >
            Archived
          </FilterChip>
        </div>

        <LeadsToolbar
          key={`${status}|${source}|${agent}|${listing}|${q}`}
          searchParams={sp}
          sources={sources.map((s) => ({ value: s, label: sourceLabel(s) }))}
          agents={agentOptions}
          properties={properties}
        />
        <ActiveFilterChips searchParams={sp} chips={chips} />
      </div>

      {archivedView ? (
        <p className="text-sm text-muted-foreground">
          Leads that stayed in Lost or Not Interested for {ARCHIVE_AFTER_DAYS} days move here automatically, and
          duplicates you merged are kept here too. Their history is saved. Bring a lead back to start working on it again.
        </p>
      ) : null}

      {!archivedView && summary.total === 0 && summary.archived === 0 ? (
        <EmptyState
          icon={Users}
          title="No leads yet"
          description="Add your first lead by hand, or import a list from Excel / Google Sheets as a CSV file."
          actions={
            <>
              <ImportLeadsButton />
              <AddLeadButton agents={agents.map((a) => ({ id: a.id, name: a.name }))} />
            </>
          }
        />
      ) : archivedView ? (
        <Card className="overflow-hidden">
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Lead</th>
                  <th>Why archived</th>
                  <th>Agent</th>
                  <th className="!text-right">Archived</th>
                  <th aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {pageData.rows.map((l) => (
                  <tr key={l.id}>
                    <td className="min-w-[200px]">
                      <PersonCell name={l.name} meta={l.mobile} href={`/portal/leads/${l.id}`} />
                    </td>
                    <td className="text-sm">
                      {l.archive_reason === "merged" ? (
                        <span>
                          Merged into{" "}
                          <Link href={`/portal/leads/${l.merged_into_id}`} className="text-primary hover:underline">
                            another lead
                          </Link>
                        </span>
                      ) : l.archive_reason === "auto_lost_90d" ? (
                        <span>
                          {ARCHIVE_AFTER_DAYS} days in{" "}
                          <Badge tone="danger">{LEAD_STATUS_LABEL[l.status] ?? (l.status === "not_interested" ? "Not Interested" : l.status)}</Badge>
                        </span>
                      ) : (
                        <span className="text-muted-foreground">Archived</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap text-muted-foreground">{l.assignee_name || "—"}</td>
                    <td className="tabular whitespace-nowrap text-right text-muted-foreground">
                      {relativeTime(l.archived_at ?? null)}
                    </td>
                    <td className="whitespace-nowrap text-right">
                      <div className="flex justify-end gap-1">
                        {l.archive_reason !== "merged" ? <ReactivateButton leadId={l.id} /> : null}
                        <DeleteForeverButton leadId={l.id} leadName={l.name} />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {pageData.total === 0 ? (
            <EmptyState
              size="section"
              icon={Archive}
              title="Nothing archived yet"
              description="Leads you merge, and leads left in Lost for a long time, will show up here."
            />
          ) : (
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
          )}
        </Card>
      ) : (
      <Card className="overflow-hidden">
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Lead</th>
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
                  <td className="min-w-[160px]">
                    <span className="block capitalize">
                      {l.interested_type || "Any type"}
                      {l.budget_max
                        ? ` · ${inrCompact(Number(l.budget_max))}`
                        : ""}
                    </span>
                    <span
                      className="block max-w-[340px] truncate text-xs text-muted-foreground"
                      title={
                        l.listing_title
                          ? `Linked property: ${[l.property_code, l.listing_title].filter(Boolean).join(" · ")}`
                          : undefined
                      }
                    >
                      {l.preferred_location || "No locality"}
                      {l.listing_id && l.property_code ? (
                        <>
                          {" · "}
                          <Building2 className="mb-px inline h-3 w-3" aria-label="Linked property" />{" "}
                          {l.property_code}
                        </>
                      ) : null}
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
        {pageData.total === 0 ? (
          <EmptyState
            size="section"
            icon={SearchX}
            title="No leads match"
            description="Try another name or number, or clear the filters to see every lead."
            actions={
              <Link href="/portal/leads" className="text-sm font-medium text-primary hover:underline">
                Clear filters
              </Link>
            }
          />
        ) : (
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
        )}
      </Card>
      )}
    </div>
  );
}

/** Leads page header: title, count line, per-tab actions, and the Leads | Insights tabs. */
function LeadsHeader({
  subtitle,
  tab,
  actions,
}: {
  subtitle: string;
  tab: "leads" | "insights";
  actions?: ReactNode;
}) {
  return (
    <PageHeader
      title={tab === "insights" ? "Lead insights" : "Leads"}
      description={subtitle}
      actions={
        <>
          <SettingsShortcut section="crm" label="CRM settings" iconOnlyOnMobile />
          {actions}
        </>
      }
    >
      <PageTabs
        label="Leads sections"
        active={tab}
        tabs={[
          { key: "leads", label: "Leads", href: "/portal/leads" },
          { key: "insights", label: "Insights", href: "/portal/leads?tab=insights" },
        ]}
      />
    </PageHeader>
  );
}
