"use client";

import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { inrCompact } from "@/lib/ui-format";
import { cn } from "@/lib/utils";

/** Minimal listing facts the search box needs; built on the server from real inventory. */
export type SearchFacet = { p: string; c: string; t: string; loc: string; bhk: number | null; price: number };

type Tab = { id: string; label: string; match: (f: SearchFacet) => boolean; params: Record<string, string>; rent: boolean };

const TABS: Tab[] = [
  { id: "buy", label: "Buy", match: (f) => f.c === "residential" && (f.p === "buy" || f.p === "sell"), params: { listing_type: "buy", category: "residential" }, rent: false },
  { id: "rent", label: "Rent", match: (f) => f.c === "residential" && (f.p === "rent" || f.p === "lease"), params: { listing_type: "rent", category: "residential" }, rent: true },
  { id: "commercial", label: "Commercial", match: (f) => f.c !== "residential", params: { category: "commercial" }, rent: false },
];

const SALE_BANDS = [5e6, 1e7, 2e7, 3e7, 5e7, 1e8];
const RENT_BANDS = [25000, 50000, 100000, 200000, 500000];

function uniq(values: string[]) {
  return [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b));
}

export function HeroSearch({
  action,
  facets,
  look,
  className,
}: {
  action: string;
  facets: SearchFacet[];
  look: "panel" | "bar" | "inline";
  className?: string;
}) {
  const tabs = TABS.filter((t) => facets.some(t.match));
  const [tabId, setTabId] = useState(tabs[0]?.id || "buy");
  const tab = tabs.find((t) => t.id === tabId) || tabs[0];
  const scoped = useMemo(() => (tab ? facets.filter(tab.match) : facets), [facets, tab]);

  const localities = uniq(scoped.map((f) => f.loc));
  const types = uniq(scoped.map((f) => f.t));
  const bhks = [...new Set(scoped.map((f) => f.bhk).filter((b): b is number => b != null))].sort((a, b) => a - b);
  const prices = scoped.map((f) => f.price).filter((p) => p > 0);
  const isRentLike = tab?.rent || (tab?.id === "commercial" && scoped.some((f) => f.p === "lease" || f.p === "rent"));
  const budgets =
    prices.length > 1 && tab?.id !== "commercial"
      ? (isRentLike ? RENT_BANDS : SALE_BANDS).filter((b) => b > Math.min(...prices) && b < Math.max(...prices) * 1.5)
      : [];

  if (!facets.length) return null;

  const field =
    look === "panel"
      ? "h-12 w-full rounded-md border border-[var(--ms-line)] bg-[var(--ms-surface)] px-3 text-base text-[var(--ms-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ms-primary)]"
      : look === "bar"
        ? "h-12 w-full border-0 bg-transparent px-3 text-base text-[var(--ms-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--ms-primary)]"
        : "h-12 w-full rounded-full border border-[var(--ms-line)] bg-[var(--ms-surface)] px-4 text-base text-[var(--ms-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ms-primary)]";
  const label = look === "panel" ? "mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[var(--ms-muted)]" : "sr-only";

  return (
    <form action={action} role="search" className={className}>
      {tab
        ? Object.entries(tab.params).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)
        : null}
      {tabs.length > 1 ? (
        <div
          role="tablist"
          aria-label="What are you looking for?"
          className={cn(
            "flex gap-1",
            look === "panel" && "mb-4 border-b border-[var(--ms-line)]",
            look === "bar" && "mb-3",
            look === "inline" && "mb-3",
          )}
        >
          {tabs.map((t) => {
            const active = t.id === tab?.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTabId(t.id)}
                className={cn(
                  "text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ms-primary)]",
                  look === "panel" &&
                    cn(
                      "-mb-px border-b-2 px-4 pb-3 pt-1",
                      active ? "border-[var(--ms-primary)] text-[var(--ms-ink)]" : "border-transparent text-[var(--ms-muted)] hover:text-[var(--ms-ink)]",
                    ),
                  look === "bar" &&
                    cn(
                      "px-3 py-1.5 tracking-wide",
                      active ? "bg-white text-[#1b1a17]" : "text-white/85 hover:text-white",
                    ),
                  look === "inline" &&
                    cn(
                      "rounded-full px-4 py-2",
                      active ? "bg-[var(--ms-ink)] text-[var(--ms-bg)]" : "text-[var(--ms-muted)] hover:bg-[var(--ms-soft)]",
                    ),
                )}
              >
                {t.label}
              </button>
            );
          })}
        </div>
      ) : null}

      <div
        className={cn(
          look === "panel" && "grid gap-3 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_auto] lg:items-end",
          look === "bar" &&
            "grid divide-y divide-[var(--ms-line)] bg-[var(--ms-surface)] shadow-[0_20px_40px_-24px_rgba(0,0,0,0.5)] sm:grid-cols-[1.3fr_1fr_auto] sm:divide-x sm:divide-y-0",
          look === "inline" && "grid gap-2 sm:grid-cols-[1.3fr_1fr_auto]",
        )}
      >
        <div>
          <label htmlFor="hs-locality" className={label}>
            Locality
          </label>
          <select id="hs-locality" name="locality" className={field} defaultValue="">
            <option value="">{localities.length > 1 ? `All ${localities.length} localities` : "Any locality"}</option>
            {localities.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
        </div>
        {types.length > 1 ? (
          <div>
            <label htmlFor="hs-type" className={label}>
              Property type
            </label>
            <select id="hs-type" name="property_type" className={field} defaultValue="">
              <option value="">Any type</option>
              {types.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
        ) : look !== "panel" ? null : (
          <div className="hidden lg:block" />
        )}
        {look === "panel" ? (
          budgets.length ? (
            <div>
              <label htmlFor="hs-budget" className={label}>
                Budget
              </label>
              <select id="hs-budget" name="max_budget" className={field} defaultValue="">
                <option value="">Any budget</option>
                {budgets.map((b) => (
                  <option key={b} value={b}>
                    Up to {inrCompact(b)}
                    {isRentLike ? " / month" : ""}
                  </option>
                ))}
              </select>
            </div>
          ) : bhks.length > 1 ? (
            <div>
              <label htmlFor="hs-bhk" className={label}>
                Bedrooms
              </label>
              <select id="hs-bhk" name="bhk" className={field} defaultValue="">
                <option value="">Any</option>
                {bhks.map((b) => (
                  <option key={b} value={b}>
                    {b} BHK
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="hidden lg:block" />
          )
        ) : null}
        <button
          type="submit"
          className={cn(
            "inline-flex h-12 items-center justify-center gap-2 px-6 text-base font-semibold transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ms-primary)] focus-visible:ring-offset-2",
            "bg-[var(--ms-primary)] text-[var(--ms-on-primary)]",
            look === "panel" && "rounded-md",
            look === "inline" && "rounded-full",
          )}
        >
          <Search className="h-4 w-4" aria-hidden />
          Search
          <span className="sr-only"> {scoped.length} properties</span>
        </button>
      </div>
    </form>
  );
}
