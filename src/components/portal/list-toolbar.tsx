import Link from "next/link";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { SoftGetForm } from "@/components/portal/soft-get-form";
import { buildQuery, type SearchParamsRecord } from "@/lib/list-query";

export type FilterOption = { value: string; label: string };

export function ListFilters({
  action,
  searchParams,
  searchName = "q",
  searchPlaceholder = "Search…",
  filters = [],
}: {
  action: string;
  searchParams: SearchParamsRecord;
  searchName?: string;
  searchPlaceholder?: string;
  filters?: Array<{
    name: string;
    label: string;
    options: FilterOption[];
  }>;
}) {
  const currentSearch = Array.isArray(searchParams[searchName])
    ? searchParams[searchName]?.[0] || ""
    : searchParams[searchName] || "";

  const managedKeys = new Set([searchName, ...filters.map((f) => f.name), "page"]);

  return (
    <SoftGetForm
      action={action}
      className="flex flex-col gap-2 md:flex-row md:flex-wrap md:items-center"
    >
      {Object.entries(searchParams).map(([key, value]) => {
        if (managedKeys.has(key) || value == null || value === "") return null;
        const serialized = Array.isArray(value) ? value[0] : value;
        if (!serialized) return null;
        return <input key={key} type="hidden" name={key} value={serialized} />;
      })}
      <div className="relative min-w-[200px] flex-1 md:max-w-sm">
        <label className="sr-only" htmlFor={searchName}>
          Search
        </label>
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
          strokeWidth={1.75}
          aria-hidden
        />
        <Input
          id={searchName}
          name={searchName}
          defaultValue={currentSearch}
          placeholder={searchPlaceholder}
          className="pl-9"
        />
      </div>
      {filters.map((filter) => {
        const current = Array.isArray(searchParams[filter.name])
          ? searchParams[filter.name]?.[0] || "all"
          : searchParams[filter.name] || "all";
        return (
          <div key={filter.name} className="min-w-[140px]">
            <label className="sr-only" htmlFor={filter.name}>
              {filter.label}
            </label>
            <select
              id={filter.name}
              name={filter.name}
              defaultValue={current}
              className="flex h-9 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {filter.options.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        );
      })}
      <div className="flex gap-2">
        <Button type="submit" size="sm">
          Apply
        </Button>
        <Button asChild type="button" size="sm" variant="ghost">
          <Link href={action}>Reset</Link>
        </Button>
      </div>
    </SoftGetForm>
  );
}

export function ListPagination({
  pathname,
  searchParams,
  page,
  totalPages,
  total,
  from,
  to,
  pageKey = "page",
  inset = false,
}: {
  pathname: string;
  searchParams: SearchParamsRecord;
  page: number;
  totalPages: number;
  total: number;
  from: number;
  to: number;
  pageKey?: string;
  /** Use inside a flush card (no CardContent padding): adds its own horizontal padding. */
  inset?: boolean;
}) {
  if (total === 0) {
    return (
      <p className={cn("py-10 text-center text-sm text-muted-foreground", inset && "px-5")}>
        No results match these filters.
      </p>
    );
  }

  const prevHref =
    page > 1
      ? `${pathname}${buildQuery(searchParams, { [pageKey]: page - 1 }, { pageKey })}`
      : null;
  const nextHref =
    page < totalPages
      ? `${pathname}${buildQuery(searchParams, { [pageKey]: page + 1 }, { pageKey })}`
      : null;

  const windowStart = Math.max(1, page - 2);
  const windowEnd = Math.min(totalPages, windowStart + 4);
  const pages = Array.from({ length: windowEnd - windowStart + 1 }, (_, i) => windowStart + i);

  return (
    <div
      className={cn(
        "flex flex-col gap-3 border-t border-border sm:flex-row sm:items-center sm:justify-between",
        inset ? "px-5 py-3" : "pt-3",
      )}
    >
      <p className="text-[13px] text-muted-foreground">
        Showing {from}–{to} of {total}
      </p>
      <div className="flex flex-wrap items-center gap-1">
        {prevHref ? (
          <Button asChild size="sm" variant="outline">
            <Link href={prevHref}>Previous</Link>
          </Button>
        ) : (
          <Button size="sm" variant="outline" disabled>
            Previous
          </Button>
        )}
        {pages.map((p) => (
          <Button
            key={p}
            asChild
            size="sm"
            variant={p === page ? "default" : "outline"}
          >
            <Link
              href={`${pathname}${buildQuery(searchParams, { [pageKey]: p }, { pageKey })}`}
            >
              {p}
            </Link>
          </Button>
        ))}
        {nextHref ? (
          <Button asChild size="sm" variant="outline">
            <Link href={nextHref}>Next</Link>
          </Button>
        ) : (
          <Button size="sm" variant="outline" disabled>
            Next
          </Button>
        )}
      </div>
    </div>
  );
}
