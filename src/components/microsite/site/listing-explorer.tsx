"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight } from "lucide-react";
import type { Listing } from "@/lib/types";
import { cn } from "@/lib/utils";
import { kindOf, purposeOf, type CardShape } from "../site-model";
import { CardGrid, PropertyCard, type CardLook } from "./property-card";

type Filter = { id: string; label: string; match: (l: Listing) => boolean; query: string };

const FILTERS: Filter[] = [
  { id: "all", label: "All", match: () => true, query: "" },
  { id: "sale", label: "Homes for sale", match: (l) => kindOf(l) === "residential" && purposeOf(l.listing_type) === "sale", query: "listing_type=buy&category=residential" },
  { id: "rent", label: "Homes for rent", match: (l) => kindOf(l) === "residential" && purposeOf(l.listing_type) === "rent", query: "listing_type=rent&category=residential" },
  { id: "commercial", label: "Commercial", match: (l) => kindOf(l) === "commercial", query: "category=commercial" },
];

/** Every listing with quick category filters; shows a few and links to the full search. */
export function ListingExplorer({
  listings,
  base,
  look,
  shape,
  limit,
}: {
  listings: Listing[];
  base: string;
  look: CardLook;
  shape: CardShape;
  limit: number;
}) {
  const filters = FILTERS.filter((f) => f.id === "all" || listings.some(f.match));
  const [active, setActive] = useState("all");
  const filter = filters.find((f) => f.id === active) || filters[0];
  const items = listings.filter(filter.match);
  const shown = items.slice(0, limit);

  return (
    <div>
      {filters.length > 2 ? (
        <div className="-mx-1 mb-6 flex gap-2 overflow-x-auto px-1 pb-1" role="tablist" aria-label="Filter properties">
          {filters.map((f) => {
            const count = listings.filter(f.match).length;
            const on = f.id === filter.id;
            return (
              <button
                key={f.id}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => setActive(f.id)}
                className={cn(
                  "inline-flex h-10 shrink-0 items-center gap-2 px-4 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ms-primary)]",
                  look === "editorial" ? "border-b-2" : "rounded-full border",
                  on
                    ? look === "editorial"
                      ? "border-[var(--ms-ink)] text-[var(--ms-ink)]"
                      : "border-[var(--ms-ink)] bg-[var(--ms-ink)] text-[var(--ms-bg)]"
                    : look === "editorial"
                      ? "border-transparent text-[var(--ms-muted)] hover:text-[var(--ms-ink)]"
                      : "border-[var(--ms-line)] bg-[var(--ms-surface)] text-[var(--ms-ink)] hover:border-[var(--ms-ink)]",
                )}
              >
                {f.label}
                <span className={cn("text-xs", on && look !== "editorial" ? "opacity-80" : "text-[var(--ms-muted)]")}>{count}</span>
              </button>
            );
          })}
        </div>
      ) : null}
      <CardGrid count={shown.length} dense={look === "exchange"}>
        {shown.map((l) => (
          <PropertyCard key={l.id} listing={l} base={base} look={look} shape={shape} />
        ))}
      </CardGrid>
      {items.length > shown.length ? (
        <div className="mt-8">
          <Link
            href={`${base}/search${filter.query ? `?${filter.query}` : ""}`}
            className="inline-flex h-11 items-center gap-2 rounded-md border border-[var(--ms-ink)] px-5 text-sm font-semibold text-[var(--ms-ink)] transition-colors hover:bg-[var(--ms-ink)] hover:text-[var(--ms-bg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ms-primary)] focus-visible:ring-offset-2"
          >
            View all {items.length} {filter.id === "all" ? "properties" : filter.label.toLowerCase()}
            <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </div>
      ) : null}
    </div>
  );
}
