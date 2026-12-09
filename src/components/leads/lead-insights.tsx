import Link from "next/link";
import { Info } from "lucide-react";
import { Card } from "@/components/ui/card";
import { buildQuery } from "@/lib/list-query";
import type { LeadBreakdown, LeadBreakdownRow } from "@/lib/leads/insights";
import { sourceLabel } from "@/lib/ui-format";
import { cn } from "@/lib/utils";

const BREAKDOWN_LABEL: Record<LeadBreakdown, string> = {
  agent: "By agent",
  property: "By property",
  portal: "By portal",
};

const GROUP_HEADING: Record<LeadBreakdown, string> = {
  agent: "Agent",
  property: "Property",
  portal: "Portal / source",
};

/** URL param on the Leads tab that each breakdown filters by. */
const GROUP_PARAM: Record<LeadBreakdown, string> = {
  agent: "agent",
  property: "listing",
  portal: "source",
};

type Metric = {
  key: "total" | "open" | "overdue" | "visits" | "converted" | "lost";
  label: string;
  /** Leads-tab params that narrow to exactly the leads behind this number. */
  drill: Record<string, string>;
  definition: string;
};

const METRICS: Metric[] = [
  { key: "total", label: "Total", drill: {}, definition: "current leads (archived leads are not counted)" },
  {
    key: "open",
    label: "Open",
    drill: { show: "open" },
    definition: "not yet Converted, Lost or Not Interested",
  },
  {
    key: "overdue",
    label: "Overdue",
    drill: { show: "overdue" },
    definition: "open leads whose follow-up time has passed",
  },
  {
    key: "visits",
    label: "Site visits",
    drill: { show: "visit" },
    definition: "leads with at least one site visit booked (cancelled visits not counted)",
  },
  { key: "converted", label: "Converted", drill: { status: "converted" }, definition: "stage is Converted" },
  { key: "lost", label: "Lost", drill: { show: "lost" }, definition: "stage is Lost or Not Interested" },
];

function groupName(by: LeadBreakdown, row: LeadBreakdownRow) {
  if (by === "agent") return row.label || "Not assigned";
  if (by === "property") {
    if (!row.key) return "No property linked";
    return [row.code, row.label].filter(Boolean).join(" · ") || "Untitled property";
  }
  return row.key ? sourceLabel(row.key) : "Unknown source";
}

function groupValue(by: LeadBreakdown, row: LeadBreakdownRow): string | null {
  if (row.key) return row.key;
  if (by === "agent") return "unassigned";
  if (by === "property") return "none";
  return null; // a blank source cannot be filtered
}

function leadsHref(params: Record<string, string>) {
  return `/portal/leads${buildQuery({}, params)}`;
}

/**
 * Leads › Insights: one compact matrix of how current leads are spread and how
 * they end up. Every name and number links back to the Leads tab with the
 * matching filter, so the records behind a number are one click away.
 */
export function LeadInsights({
  by,
  rows,
}: {
  by: LeadBreakdown;
  rows: LeadBreakdownRow[];
}) {
  const totals = METRICS.reduce(
    (acc, m) => ({ ...acc, [m.key]: rows.reduce((s, r) => s + r[m.key], 0) }),
    {} as Record<Metric["key"], number>,
  );
  const totalRate = totals.total ? Math.round((totals.converted / totals.total) * 1000) / 10 : null;

  return (
    <div className="space-y-4">
      <nav aria-label="Group leads by" className="flex flex-wrap gap-2">
        {(Object.keys(BREAKDOWN_LABEL) as LeadBreakdown[]).map((key) => {
          const active = key === by;
          return (
            <Link
              key={key}
              href={`/portal/leads?tab=insights&by=${key}`}
              aria-current={active ? "page" : undefined}
              scroll={false}
              className={cn(
                "inline-flex h-9 items-center rounded-md border px-3.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                active
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card text-foreground hover:bg-accent",
              )}
            >
              {BREAKDOWN_LABEL[key]}
            </Link>
          );
        })}
      </nav>

      <Card className="overflow-hidden">
        {rows.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-muted-foreground">
            No current leads yet. Numbers show up here once leads come in.
          </p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <caption className="sr-only">
                Leads {BREAKDOWN_LABEL[by].toLowerCase()}. Select a name or number to see those leads.
              </caption>
              <thead>
                <tr>
                  <th scope="col" className="sticky left-0 z-[1]">{GROUP_HEADING[by]}</th>
                  {METRICS.map((m) => (
                    <th key={m.key} scope="col" className="!text-right">
                      {m.label}
                    </th>
                  ))}
                  <th scope="col" className="!text-right">
                    Conversion
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const value = groupValue(by, row);
                  const base = value ? { [GROUP_PARAM[by]]: value } : null;
                  const name = groupName(by, row);
                  return (
                    <tr key={row.key ?? "none"}>
                      <td className="sticky left-0 z-[1] min-w-[160px] max-w-[320px] bg-card">
                        {base ? (
                          <Link
                            href={leadsHref(base)}
                            className={cn(
                              "block truncate font-medium text-primary hover:underline focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                              !row.key && "text-muted-foreground",
                            )}
                            title={name}
                          >
                            {name}
                          </Link>
                        ) : (
                          <span className="block truncate text-muted-foreground">{name}</span>
                        )}
                      </td>
                      {METRICS.map((m) => (
                        <MetricCell
                          key={m.key}
                          value={row[m.key]}
                          href={base ? leadsHref({ ...base, ...m.drill }) : null}
                          label={`${m.label} leads for ${name}`}
                          warn={m.key === "overdue"}
                        />
                      ))}
                      <td className="tabular text-right">
                        {row.conversion_rate == null ? "—" : `${row.conversion_rate}%`}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="font-medium [&>td]:border-t [&>td]:border-border [&>td]:bg-muted/50">
                  <td className="sticky left-0 z-[1] !bg-muted">Total</td>
                  {METRICS.map((m) => (
                    <MetricCell
                      key={m.key}
                      value={totals[m.key]}
                      href={leadsHref(m.drill)}
                      label={`All ${m.label.toLowerCase()} leads`}
                      warn={m.key === "overdue"}
                    />
                  ))}
                  <td className="tabular text-right">{totalRate == null ? "—" : `${totalRate}%`}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </Card>

      <div className="flex flex-col gap-2 text-xs text-muted-foreground sm:flex-row sm:items-start sm:justify-between">
        <p className="flex items-center gap-1.5">
          <Info className="h-3.5 w-3.5 shrink-0" aria-hidden />
          Select a name or number to see the matching leads.
        </p>
        <details className="sm:max-w-md">
          <summary className="cursor-pointer list-none hover:text-foreground focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
            What the numbers mean
          </summary>
          <dl className="mt-2 space-y-1 rounded-lg border border-border bg-card p-3 text-card-foreground">
            {METRICS.map((m) => (
              <div key={m.key}>
                <dt className="inline font-medium">{m.label}:</dt> <dd className="inline">{m.definition}</dd>
              </div>
            ))}
            <div>
              <dt className="inline font-medium">Conversion:</dt> <dd className="inline">Converted ÷ Total</dd>
            </div>
            {by === "portal" ? (
              <p className="pt-1">Grouped by where each lead came from: property portals, website, WhatsApp and others.</p>
            ) : null}
            {by === "property" ? (
              <p className="pt-1">Grouped by the property linked to each lead.</p>
            ) : null}
          </dl>
        </details>
      </div>
    </div>
  );
}

function MetricCell({
  value,
  href,
  label,
  warn,
}: {
  value: number;
  href: string | null;
  label: string;
  warn?: boolean;
}) {
  const tone = value === 0 ? "text-muted-foreground" : warn ? "font-medium text-warning" : "";
  if (!href || value === 0) {
    return <td className={cn("tabular text-right", tone)}>{value}</td>;
  }
  return (
    <td className="tabular text-right">
      <Link
        href={href}
        aria-label={`${value} ${label}`}
        className={cn(
          "-mx-1.5 inline-block rounded-sm px-1.5 hover:bg-accent hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          tone,
        )}
      >
        {value}
      </Link>
    </td>
  );
}
