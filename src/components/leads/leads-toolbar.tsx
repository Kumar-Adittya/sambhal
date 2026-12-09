import Link from "next/link";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SoftGetForm } from "@/components/portal/soft-get-form";
import { buildQuery, spGet, type SearchParamsRecord } from "@/lib/list-query";
import { cn } from "@/lib/utils";

type Option = { value: string; label: string };

/** Params the toolbar form owns; everything else (stage chip, archive view, drill-down) is kept as hidden fields. */
const MANAGED = new Set(["q", "source", "agent", "listing", "page"]);

const selectClass =
  "flex h-9 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/**
 * Leads tab search + a "Filters" disclosure for the less-used filters
 * (source, agent, property). Plain GET form: same URL params as before.
 */
export function LeadsToolbar({
  searchParams,
  sources,
  agents,
  properties,
}: {
  searchParams: SearchParamsRecord;
  sources: Option[];
  agents: Option[];
  properties: Option[];
}) {
  const current = {
    source: spGet(searchParams, "source", "all"),
    agent: spGet(searchParams, "agent", "all"),
    listing: spGet(searchParams, "listing", "all"),
  };
  const activeCount = Object.values(current).filter((v) => v !== "all").length;

  return (
    <SoftGetForm action="/portal/leads" className="flex items-start gap-2">
      {Object.entries(searchParams).map(([key, value]) => {
        if (MANAGED.has(key)) return null;
        const v = Array.isArray(value) ? value[0] : value;
        return v ? <input key={key} type="hidden" name={key} value={v} /> : null;
      })}
      <div className="relative min-w-0 flex-1">
        <label className="sr-only" htmlFor="q">
          Search leads
        </label>
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
          strokeWidth={1.75}
          aria-hidden
        />
        <Input
          id="q"
          name="q"
          type="search"
          defaultValue={spGet(searchParams, "q")}
          placeholder="Search name, mobile, locality or portal ID"
          className="pl-9"
        />
      </div>
      <details className="relative shrink-0">
        <summary
          className={cn(
            "inline-flex h-9 cursor-pointer list-none items-center gap-2 rounded-md border border-border bg-card px-3 text-sm font-medium shadow-xs transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden",
            activeCount > 0 && "border-primary/50 text-primary",
          )}
        >
          <SlidersHorizontal className="h-4 w-4" strokeWidth={1.75} aria-hidden />
          <span className="max-sm:sr-only">Filters</span>
          {activeCount > 0 ? (
            <span className="tabular rounded-sm bg-brand-soft px-1.5 text-xs text-brand-soft-foreground">
              {activeCount}
            </span>
          ) : null}
        </summary>
        <div className="absolute right-0 z-20 mt-2 w-[min(18rem,calc(100vw-2rem))] space-y-3 rounded-lg border border-border bg-popover p-3 text-popover-foreground shadow-lg">
          <FilterSelect name="source" label="Source" value={current.source} anyLabel="Any source" options={sources} />
          <FilterSelect
            name="agent"
            label="Agent"
            value={current.agent}
            anyLabel="Any agent"
            options={[{ value: "unassigned", label: "Not assigned" }, ...agents]}
          />
          <FilterSelect
            name="listing"
            label="Property"
            value={current.listing}
            anyLabel="Any property"
            options={[{ value: "none", label: "No property linked" }, ...properties]}
          />
          <div className="flex justify-end gap-2 pt-1">
            <Button asChild size="sm" variant="ghost">
              <Link href={`/portal/leads${buildQuery(searchParams, { source: null, agent: null, listing: null, page: null })}`}>
                Clear
              </Link>
            </Button>
            <Button type="submit" size="sm">
              Apply
            </Button>
          </div>
        </div>
      </details>
    </SoftGetForm>
  );
}

function FilterSelect({
  name,
  label,
  value,
  anyLabel,
  options,
}: {
  name: string;
  label: string;
  value: string;
  anyLabel: string;
  options: Option[];
}) {
  const id = `filter-${name}`;
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="text-xs font-medium text-muted-foreground">
        {label}
      </label>
      <select id={id} name={name} defaultValue={value} className={selectClass}>
        <option value="all">{anyLabel}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

/** Removable chips for filters that came from Filters or an Insights drill-down. */
export function ActiveFilterChips({
  searchParams,
  chips,
}: {
  searchParams: SearchParamsRecord;
  chips: Array<{ param: string; label: string }>;
}) {
  if (chips.length === 0) return null;
  const clearAll = Object.fromEntries(chips.map((c) => [c.param, null]));
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <span className="text-muted-foreground">Showing</span>
      {chips.map((c) => (
        <Link
          key={c.param}
          href={`/portal/leads${buildQuery(searchParams, { [c.param]: null, page: null })}`}
          aria-label={`Remove filter: ${c.label}`}
          className="inline-flex h-7 items-center gap-1.5 rounded-md border border-border bg-brand-soft px-2.5 text-brand-soft-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {c.label}
          <X className="h-3.5 w-3.5" aria-hidden />
        </Link>
      ))}
      {chips.length > 1 ? (
        <Link
          href={`/portal/leads${buildQuery(searchParams, { ...clearAll, page: null })}`}
          className="text-primary hover:underline"
        >
          Clear all
        </Link>
      ) : null}
    </div>
  );
}
