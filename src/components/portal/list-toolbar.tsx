import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
    <form
      action={action}
      method="get"
      className="flex flex-col gap-3 rounded-lg border border-[var(--border)] bg-card p-3 shadow-xs md:flex-row md:flex-wrap md:items-end"
    >
      {Object.entries(searchParams).map(([key, value]) => {
        if (managedKeys.has(key) || value == null || value === "") return null;
        const serialized = Array.isArray(value) ? value[0] : value;
        if (!serialized) return null;
        return <input key={key} type="hidden" name={key} value={serialized} />;
      })}
      <div className="min-w-[180px] flex-1 space-y-1">
        <label className="text-xs font-medium text-[var(--muted-foreground)]" htmlFor={searchName}>
          Search
        </label>
        <Input
          id={searchName}
          name={searchName}
          defaultValue={currentSearch}
          placeholder={searchPlaceholder}
        />
      </div>
      {filters.map((filter) => {
        const current = Array.isArray(searchParams[filter.name])
          ? searchParams[filter.name]?.[0] || "all"
          : searchParams[filter.name] || "all";
        return (
          <div key={filter.name} className="min-w-[140px] space-y-1">
            <label className="text-xs font-medium text-[var(--muted-foreground)]" htmlFor={filter.name}>
              {filter.label}
            </label>
            <select
              id={filter.name}
              name={filter.name}
              defaultValue={current}
              className="flex h-10 w-full rounded-md border border-[var(--border)] bg-white px-3 text-sm"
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
        <Button asChild type="button" size="sm" variant="outline">
          <Link href={action}>Reset</Link>
        </Button>
      </div>
    </form>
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
}: {
  pathname: string;
  searchParams: SearchParamsRecord;
  page: number;
  totalPages: number;
  total: number;
  from: number;
  to: number;
  pageKey?: string;
}) {
  if (total === 0) {
    return <p className="text-sm text-[var(--muted-foreground)]">No results.</p>;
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
    <div className="flex flex-col gap-3 border-t border-[var(--border)] pt-3 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-sm text-[var(--muted-foreground)]">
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
