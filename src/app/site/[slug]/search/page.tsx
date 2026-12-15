import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SlidersHorizontal, X } from "lucide-react";
import { SiteFooter, SiteHeader, Wrap } from "@/components/microsite/site/blocks";
import { CardGrid, PropertyCard } from "@/components/microsite/site/property-card";
import { buildSiteCtx } from "@/components/microsite/site/site-context";
import { LOOK } from "@/components/microsite/site/themes";
import { inrCompact } from "@/lib/ui-format";
import { cn } from "@/lib/utils";
import { listProjects } from "@/lib/brands";
import { getPublicDealer, getPublicListings, trackWebsiteEvent } from "@/lib/queries";

type SearchParams = Record<string, string | string[] | undefined>;

function one(value: string | string[] | undefined) {
  if (Array.isArray(value)) return value[0];
  return value;
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const dealer = await getPublicDealer(slug);
  return { title: dealer ? `Properties | ${dealer.business_name}` : "Properties" };
}

const LABELS: Record<string, string> = {
  q: "Keyword",
  city: "City",
  locality: "Locality",
  property_type: "Type",
  listing_type: "Purpose",
  category: "Category",
  bhk: "Bedrooms",
  furnishing: "Furnishing",
  availability: "Availability",
  min_budget: "Min",
  max_budget: "Max",
};

export default async function MicrositeSearchPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  const dealer = await getPublicDealer(slug);
  if (!dealer) notFound();

  const filters = {
    q: one(sp.q),
    city: one(sp.city),
    locality: one(sp.locality),
    property_type: one(sp.property_type),
    listing_type: one(sp.listing_type),
    category: one(sp.category),
    bhk: one(sp.bhk),
    furnishing: one(sp.furnishing),
    availability: one(sp.availability),
    min_budget: one(sp.min_budget),
    max_budget: one(sp.max_budget),
    sort: one(sp.sort),
  };

  const [listings, inventory, projects] = await Promise.all([
    getPublicListings(dealer.account_id, filters),
    // Unfiltered inventory: filter options come from what actually exists.
    getPublicListings(dealer.account_id),
    listProjects(dealer.account_id).catch(() => []),
  ]);
  await trackWebsiteEvent({
    accountId: dealer.account_id,
    eventType: "page_view",
    path: `/site/${slug}/search`,
    source: "website",
    meta: { filters },
  });

  const ctx = buildSiteCtx(dealer, inventory, projects);
  const look = LOOK[ctx.theme];
  const f = ctx.inv.filters;
  const cities = [...new Set(inventory.map((l) => l.city?.trim()).filter(Boolean))] as string[];
  const rentMode = filters.listing_type === "rent" || filters.listing_type === "lease";
  const budgets = rentMode ? f.budgets.rent : f.budgets.sale;

  const active = Object.entries(filters).filter(([k, v]) => v && k !== "sort") as [string, string][];
  const without = (key: string) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(filters)) if (v && k !== key) q.set(k, v);
    const s = q.toString();
    return `${ctx.base}/search${s ? `?${s}` : ""}`;
  };
  const display = (k: string, v: string) => {
    if (k === "listing_type") return f.purposes.find((p) => p.value === v)?.label || v;
    if (k === "bhk") return `${v} BHK`;
    if (k === "min_budget" || k === "max_budget") return inrCompact(Number(v));
    if (k === "category" || k === "availability" || k === "furnishing") return v.replace(/[_-]+/g, " ");
    return v;
  };

  const field =
    "h-11 w-full rounded-md border border-[var(--ms-line)] bg-[var(--ms-surface)] px-3 text-base text-[var(--ms-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ms-primary)]";
  const labelCls = "mb-1.5 block text-sm font-medium text-[var(--ms-ink)]";

  const Select = ({ name, label, options, value }: { name: string; label: string; options: { value: string; label: string; count?: number }[]; value?: string }) =>
    options.length > 1 || value ? (
      <div>
        <label htmlFor={`f-${name}`} className={labelCls}>
          {label}
        </label>
        <select id={`f-${name}`} name={name} defaultValue={value || ""} className={field}>
          <option value="">Any</option>
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
              {o.count != null ? ` (${o.count})` : ""}
            </option>
          ))}
        </select>
      </div>
    ) : null;

  const filterForm = (
    <form className="space-y-4" action={`${ctx.base}/search`}>
      <div>
        <label htmlFor="f-q" className={labelCls}>
          Keyword
        </label>
        <input id="f-q" name="q" defaultValue={filters.q || ""} placeholder="Project, locality or ref" className={field} />
      </div>
      <Select name="listing_type" label="Purpose" options={f.purposes} value={filters.listing_type} />
      <Select name="category" label="Category" options={f.categories} value={filters.category} />
      <Select name="property_type" label="Property type" options={f.types} value={filters.property_type} />
      {cities.length > 1 ? <Select name="city" label="City" options={cities.map((c) => ({ value: c, label: c }))} value={filters.city} /> : null}
      <Select name="locality" label="Locality" options={f.localities} value={filters.locality} />
      <Select name="bhk" label="Bedrooms" options={f.bhk} value={filters.bhk} />
      <Select name="furnishing" label="Furnishing" options={f.furnishing} value={filters.furnishing} />
      <Select name="availability" label="Availability" options={f.availability} value={filters.availability} />
      {budgets.length ? (
        <Select name="max_budget" label={rentMode ? "Monthly rent up to" : "Budget up to"} options={budgets} value={filters.max_budget} />
      ) : null}
      <input type="hidden" name="sort" value={filters.sort || ""} />
      <button
        type="submit"
        className="h-11 w-full rounded-md bg-[var(--ms-primary)] text-base font-semibold text-[var(--ms-on-primary)] hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ms-primary)] focus-visible:ring-offset-2"
      >
        Show properties
      </button>
    </form>
  );

  return (
    <div className="ms-site ms-page min-h-screen overflow-x-clip bg-[var(--ms-bg)] text-[var(--ms-ink)]">
      <SiteHeader ctx={ctx} look={look} />
      <Wrap look={look} className="pb-20 pt-10">
        <nav aria-label="Breadcrumb" className="text-sm text-[var(--ms-muted)]">
          <Link href={ctx.base} className="hover:text-[var(--ms-ink)]">
            Home
          </Link>{" "}
          / <span className="text-[var(--ms-ink)]">Properties</span>
        </nav>
        <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
          <h1 className="font-display text-3xl text-[var(--ms-ink)] md:text-4xl">
            {listings.length} {listings.length === 1 ? "property" : "properties"}
            {filters.locality ? ` in ${filters.locality}` : ""}
          </h1>
          <form action={`${ctx.base}/search`} className="flex items-center gap-2">
            {Object.entries(filters).map(([k, v]) => (v && k !== "sort" ? <input key={k} type="hidden" name={k} value={v} /> : null))}
            <label htmlFor="sort" className="text-sm text-[var(--ms-muted)]">
              Sort
            </label>
            <select id="sort" name="sort" defaultValue={filters.sort || ""} className={cn(field, "h-10 w-auto")}>
              <option value="">Recommended</option>
              <option value="newest">Newest</option>
              <option value="price_asc">Price: low to high</option>
              <option value="price_desc">Price: high to low</option>
            </select>
            <button type="submit" className="h-10 rounded-md border border-[var(--ms-line)] px-3 text-sm font-medium">
              Apply
            </button>
          </form>
        </div>

        {active.length ? (
          <ul className="mt-5 flex flex-wrap gap-2">
            {active.map(([k, v]) => (
              <li key={k}>
                <Link
                  href={without(k)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--ms-line)] bg-[var(--ms-surface)] px-3 text-sm text-[var(--ms-ink)] hover:border-[var(--ms-ink)]"
                >
                  <span className="text-[var(--ms-muted)]">{LABELS[k]}:</span> <span className="capitalize">{display(k, v)}</span>
                  <X className="h-3.5 w-3.5" aria-hidden />
                  <span className="sr-only">Remove filter</span>
                </Link>
              </li>
            ))}
            <li>
              <Link href={`${ctx.base}/search`} className="inline-flex h-9 items-center px-2 text-sm font-medium underline underline-offset-4">
                Clear all
              </Link>
            </li>
          </ul>
        ) : null}

        <div className="mt-8 grid gap-10 lg:grid-cols-[280px_1fr]">
          <aside>
            <details className="group rounded-lg border border-[var(--ms-line)] bg-[var(--ms-surface)] lg:hidden">
              <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-base font-semibold [&::-webkit-details-marker]:hidden">
                <SlidersHorizontal className="h-4 w-4" aria-hidden />
                Filters
              </summary>
              <div className="border-t border-[var(--ms-line)] p-4">{filterForm}</div>
            </details>
            <div className="sticky top-24 hidden rounded-lg border border-[var(--ms-line)] bg-[var(--ms-surface)] p-5 lg:block">
              <h2 className="mb-4 text-base font-semibold">Filters</h2>
              {filterForm}
            </div>
          </aside>
          <div>
            {listings.length ? (
              <CardGrid count={listings.length} className={listings.length > 2 ? "lg:grid-cols-2 xl:grid-cols-3" : ""}>
                {listings.map((l, i) => (
                  <PropertyCard key={l.id} listing={l} base={ctx.base} look={look} shape={ctx.shape} priority={i < 3} />
                ))}
              </CardGrid>
            ) : (
              <div className="rounded-lg border border-dashed border-[var(--ms-line)] bg-[var(--ms-surface)] px-6 py-14 text-center">
                <p className="font-display text-2xl text-[var(--ms-ink)]">No properties match these filters</p>
                <p className="mx-auto mt-2 max-w-md text-base text-[var(--ms-muted)]">
                  Try removing a filter, or tell {dealer.business_name} what you need and they will look for you.
                </p>
                <div className="mt-6 flex flex-wrap justify-center gap-3">
                  <Link href={`${ctx.base}/search`} className="inline-flex h-11 items-center rounded-md border border-[var(--ms-ink)] px-5 text-sm font-semibold">
                    Clear filters
                  </Link>
                  <Link href={`${ctx.base}#contact`} className="inline-flex h-11 items-center rounded-md bg-[var(--ms-primary)] px-5 text-sm font-semibold text-[var(--ms-on-primary)]">
                    Share your requirement
                  </Link>
                </div>
              </div>
            )}
          </div>
        </div>
      </Wrap>
      <SiteFooter ctx={ctx} look={look} />
    </div>
  );
}
