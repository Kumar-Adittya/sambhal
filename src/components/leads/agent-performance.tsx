import Link from "next/link";
import { Info } from "lucide-react";
import { Card } from "@/components/ui/card";
import { buildQuery, type SearchParamsRecord } from "@/lib/list-query";
import type { AgentMetric } from "@/lib/queries";
import { cn } from "@/lib/utils";

/**
 * "By agent" on the Leads page: workload and results per agent, using the same
 * filters as the list. Clicking a row filters the list to that agent.
 */
export function AgentPerformance({
  rows,
  searchParams,
  activeAgent,
  statusFiltered,
}: {
  rows: AgentMetric[];
  searchParams: SearchParamsRecord;
  activeAgent: string;
  statusFiltered: boolean;
}) {
  const filtered = Object.entries(searchParams).some(
    ([k, v]) => ["status", "source", "q"].includes(k) && v && v !== "all",
  );
  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-baseline justify-between gap-2 px-4 pt-4">
        <div>
          <p className="text-sm font-medium">By agent</p>
          <p className="text-xs text-muted-foreground">
            {filtered ? "For the filters below" : "All current leads (archived leads not counted)"} · tap a name to see their leads
          </p>
        </div>
        <details className="relative text-xs text-muted-foreground">
          <summary className="flex cursor-pointer list-none items-center gap-1 hover:text-foreground">
            <Info className="h-3.5 w-3.5" aria-hidden /> What the numbers mean
          </summary>
          <dl className="absolute right-0 z-10 mt-1 w-72 space-y-1.5 rounded-lg border border-border bg-popover p-3 text-popover-foreground shadow-lg">
            <div><dt className="inline font-medium">Assigned:</dt> <dd className="inline">leads given to the agent</dd></div>
            <div><dt className="inline font-medium">Open:</dt> <dd className="inline">assigned leads not yet Converted or Lost</dd></div>
            <div><dt className="inline font-medium">Overdue:</dt> <dd className="inline">open leads whose follow-up time has passed</dd></div>
            <div><dt className="inline font-medium">Converted:</dt> <dd className="inline">stage is Converted</dd></div>
            <div><dt className="inline font-medium">Lost:</dt> <dd className="inline">stage is Lost or Not Interested</dd></div>
            <div><dt className="inline font-medium">Conversion:</dt> <dd className="inline">Converted ÷ Assigned</dd></div>
          </dl>
        </details>
      </div>
      {rows.length === 0 ? (
        <p className="px-4 pb-5 pt-3 text-sm text-muted-foreground">
          No leads match these filters yet. Assign leads to agents to see their numbers here.
        </p>
      ) : (
        <div className="table-wrap mt-2">
          <table className="data-table">
            <thead>
              <tr>
                <th>Agent</th>
                <th className="!text-right">Assigned</th>
                <th className="!text-right">Open</th>
                <th className="!text-right">Overdue</th>
                <th className="!text-right">Converted</th>
                <th className="!text-right">Lost</th>
                <th className="!text-right">Conversion</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((a) => {
                const key = a.user_id || "unassigned";
                const selected = activeAgent === key;
                return (
                  <tr key={key} className={cn(selected && "[&>td]:bg-brand-soft")}>
                    <td>
                      <Link
                        href={`/portal/leads${buildQuery(searchParams, { agent: selected ? null : key, page: null })}`}
                        className={cn("font-medium hover:underline", !a.user_id && "text-muted-foreground")}
                        aria-current={selected ? "true" : undefined}
                      >
                        {a.name || "Not assigned"}
                      </Link>
                    </td>
                    <td className="tabular text-right">{a.assigned}</td>
                    <td className="tabular text-right">{a.active}</td>
                    <td className={cn("tabular text-right", a.overdue_follow_ups > 0 ? "font-medium text-warning" : "text-muted-foreground")}>
                      {a.overdue_follow_ups}
                    </td>
                    <td className="tabular text-right">{a.converted}</td>
                    <td className="tabular text-right text-muted-foreground">{a.lost}</td>
                    <td className="tabular text-right">
                      {statusFiltered || a.conversion_rate == null ? (
                        <span className="text-muted-foreground" title="Not shown while a stage filter is on">—</span>
                      ) : (
                        `${a.conversion_rate}%`
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
