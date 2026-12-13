import Link from "next/link";
import { Search, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SoftGetForm } from "@/components/portal/soft-get-form";
import { buildQuery, spGet, type SearchParamsRecord } from "@/lib/list-query";
import { cn } from "@/lib/utils";

/** Params this form owns; the status chip and anything else stay as hidden fields. */
const MANAGED = new Set(["q", "listing_type", "page"]);

const TYPE_OPTIONS = [
  { value: "all", label: "All intents" },
  { value: "sale", label: "For sale" },
  { value: "rent", label: "For rent" },
  { value: "lease", label: "For lease" },
];

/**
 * Properties search + a "Filters" disclosure, built like the Leads toolbar so both lists
 * search and filter the same way. Plain GET form: same URL params (q, listing_type) as before.
 */
export function PropertiesToolbar({ searchParams }: { searchParams: SearchParamsRecord }) {
  const listingType = spGet(searchParams, "listing_type", "all");
  const activeCount = listingType !== "all" ? 1 : 0;

  return (
    <SoftGetForm action="/portal/properties" className="flex items-start gap-2">
      {Object.entries(searchParams).map(([key, value]) => {
        if (MANAGED.has(key)) return null;
        const v = Array.isArray(value) ? value[0] : value;
        return v ? <input key={key} type="hidden" name={key} value={v} /> : null;
      })}
      <div className="relative min-w-0 flex-1">
        <label className="sr-only" htmlFor="q">
          Search properties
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
          placeholder="Search title, locality or property code"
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
          <div className="space-y-1">
            <label htmlFor="filter-listing_type" className="text-xs font-medium text-muted-foreground">
              For sale or rent
            </label>
            <select
              id="filter-listing_type"
              name="listing_type"
              defaultValue={listingType}
              className="flex h-9 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {TYPE_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <Button asChild size="sm" variant="ghost">
              <Link href={`/portal/properties${buildQuery(searchParams, { listing_type: null, page: null })}`}>Clear</Link>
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
