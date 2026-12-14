import Link from "next/link";
import { notFound } from "next/navigation";
import { CityFilterSelect } from "@/components/microsite/city-filter-select";
import { ListingCard } from "@/components/microsite/listing-card";
import { SiteBrand } from "@/components/microsite/site-brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getPublicDealer, getPublicListings, trackWebsiteEvent } from "@/lib/queries";

type SearchParams = Record<string, string | string[] | undefined>;

function one(value: string | string[] | undefined) {
  if (Array.isArray(value)) return value[0];
  return value;
}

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

  const [listings, inventoryForCities] = await Promise.all([
    getPublicListings(dealer.account_id, filters),
    // Unfiltered inventory so the city dropdown keeps every listing city, not only the filtered set.
    getPublicListings(dealer.account_id),
  ]);
  const inventoryCities = inventoryForCities.map((l) => l.city);
  await trackWebsiteEvent({
    accountId: dealer.account_id,
    eventType: "page_view",
    path: `/site/${slug}/search`,
    source: "website",
    meta: { filters },
  });

  return (
    <div className="min-h-screen bg-[var(--background)]">
      <header className="border-b border-[var(--border)] bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 md:px-6">
          <SiteBrand
            href={`/site/${slug}`}
            name={dealer.business_name}
            logoUrl={dealer.logo_url}
            subtitle="Advanced property search"
            nameClassName="text-xl md:text-xl"
          />
          <Link href={`/site/${slug}`} className="text-sm text-[var(--muted-foreground)] hover:text-[var(--ms-primary)]">
            Home
          </Link>
        </div>
      </header>

      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-8 md:grid-cols-[280px_1fr] md:px-6">
        <aside className="h-fit rounded-xl border border-[var(--border)] bg-white p-4 shadow-sm">
          <h1 className="font-display text-xl text-[var(--ms-primary)]">Filters</h1>
          <form className="mt-4 space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="q">Keyword</Label>
              <Input id="q" name="q" defaultValue={filters.q || ""} placeholder="Title or locality" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="city">City</Label>
              <CityFilterSelect
                id="city"
                name="city"
                value={filters.city}
                extraCities={[dealer.city, ...inventoryCities]}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="locality">Locality</Label>
              <Input id="locality" name="locality" defaultValue={filters.locality || ""} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="listing_type">Listing type</Label>
              <select
                id="listing_type"
                name="listing_type"
                defaultValue={filters.listing_type || ""}
                className="flex h-10 w-full rounded-md border border-[var(--border)] bg-white px-3 text-sm"
              >
                <option value="">Any</option>
                <option value="buy">Buy</option>
                <option value="rent">Rent</option>
                <option value="lease">Lease</option>
                <option value="sell">Sell</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="category">Category</Label>
              <select
                id="category"
                name="category"
                defaultValue={filters.category || ""}
                className="flex h-10 w-full rounded-md border border-[var(--border)] bg-white px-3 text-sm"
              >
                <option value="">Any</option>
                <option value="residential">Residential</option>
                <option value="commercial">Commercial</option>
                <option value="industrial">Industrial</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="property_type">Property type</Label>
              <Input
                id="property_type"
                name="property_type"
                defaultValue={filters.property_type || ""}
                placeholder="Apartment, Villa…"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="bhk">BHK</Label>
              <select
                id="bhk"
                name="bhk"
                defaultValue={filters.bhk || ""}
                className="flex h-10 w-full rounded-md border border-[var(--border)] bg-white px-3 text-sm"
              >
                <option value="">Any</option>
                {[1, 2, 3, 4, 5].map((n) => (
                  <option key={n} value={n}>
                    {n} BHK
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="furnishing">Furnishing</Label>
              <select
                id="furnishing"
                name="furnishing"
                defaultValue={filters.furnishing || ""}
                className="flex h-10 w-full rounded-md border border-[var(--border)] bg-white px-3 text-sm"
              >
                <option value="">Any</option>
                <option value="Furnished">Furnished</option>
                <option value="Semi-furnished">Semi-furnished</option>
                <option value="Unfurnished">Unfurnished</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="availability">Availability</Label>
              <select
                id="availability"
                name="availability"
                defaultValue={filters.availability || ""}
                className="flex h-10 w-full rounded-md border border-[var(--border)] bg-white px-3 text-sm"
              >
                <option value="">Any</option>
                <option value="available">Available</option>
                <option value="ready_to_move">Ready to move</option>
                <option value="under_construction">Under construction</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1.5">
                <Label htmlFor="min_budget">Min ₹</Label>
                <Input
                  id="min_budget"
                  name="min_budget"
                  type="number"
                  defaultValue={filters.min_budget || ""}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="max_budget">Max ₹</Label>
                <Input
                  id="max_budget"
                  name="max_budget"
                  type="number"
                  defaultValue={filters.max_budget || ""}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="sort">Sort</Label>
              <select
                id="sort"
                name="sort"
                defaultValue={filters.sort || ""}
                className="flex h-10 w-full rounded-md border border-[var(--border)] bg-white px-3 text-sm"
              >
                <option value="">Featured first</option>
                <option value="newest">Newest</option>
                <option value="price_asc">Price: low to high</option>
                <option value="price_desc">Price: high to low</option>
              </select>
            </div>
            <Button type="submit" className="w-full bg-[var(--ms-primary)] text-white">
              Apply filters
            </Button>
          </form>
        </aside>

        <section>
          <div className="mb-5">
            <h2 className="font-display text-2xl text-[var(--ms-primary)]">
              {listings.length} propert{listings.length === 1 ? "y" : "ies"}
            </h2>
            <p className="text-sm text-[var(--muted-foreground)]">
              {filters.city
                ? `Matching your filters in ${filters.city}`
                : "Matching your filters across all cities"}
            </p>
          </div>
          {listings.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--border)] bg-white p-10 text-center text-[var(--muted-foreground)]">
              No listings match these filters. Try widening budget or locality.
            </div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {listings.map((listing) => (
                <ListingCard
                  key={listing.id}
                  listing={listing}
                  slug={slug}
                  variant={dealer.template_id}
                />
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
