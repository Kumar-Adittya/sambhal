import Link from "next/link";
import type { Listing, PublicDealer } from "@/lib/types";
import { CityFilterSelect } from "../city-filter-select";
import { CtaBar } from "../cta-bar";
import { DealerContactSection, dealerPhone } from "../dealer-contact";
import { ListingCard } from "../listing-card";
import { SiteBrand } from "../site-brand";
import { WhyChooseUsSection } from "../why-choose-us";

export function MarketplaceTemplate({
  dealer,
  listings,
}: {
  dealer: PublicDealer;
  listings: Listing[];
}) {
  const phone = dealerPhone(dealer);
  const featured = listings.filter((l) => l.featured).slice(0, 6);
  const latest = [...listings].slice(0, 6);
  const localities = Array.from(new Set(listings.map((l) => l.locality))).slice(0, 8);
  const buy = listings.filter((l) => l.listing_type === "buy").length;
  const rent = listings.filter((l) => l.listing_type === "rent").length;
  const commercial = listings.filter((l) => l.category === "commercial").length;

  return (
    <div className="bg-[#f5f7fb] text-[var(--ms-ink)]">
      <header className="border-b border-[var(--border)] bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4">
          <SiteBrand
            name={dealer.business_name}
            logoUrl={dealer.logo_url}
            subtitle={dealer.city ? `${dealer.city} marketplace` : "Marketplace"}
          />
          <nav className="hidden gap-5 text-sm md:flex">
            <Link href={`/site/${dealer.slug}/search?listing_type=buy`}>Buy</Link>
            <Link href={`/site/${dealer.slug}/search?listing_type=rent`}>Rent</Link>
            <Link href={`/site/${dealer.slug}/search?category=commercial`}>Commercial</Link>
            <a href="#contact">Contact</a>
          </nav>
        </div>
      </header>

      <section className="relative overflow-hidden bg-[var(--ms-primary)] text-white">
        <div
          className="absolute inset-0 opacity-30"
          style={{
            background:
              "radial-gradient(700px 320px at 20% 20%, rgba(255,255,255,0.35), transparent), radial-gradient(600px 280px at 90% 10%, rgba(245,166,35,0.45), transparent)",
          }}
        />
        <div className="relative mx-auto max-w-6xl px-5 py-14 md:py-20">
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-white/70">Search first</p>
          <h1 className="mt-3 max-w-3xl font-display text-4xl md:text-5xl">
            {dealer.hero_title || "Find the right home faster"}
          </h1>
          <p className="mt-4 max-w-2xl text-white/80">
            {dealer.hero_subtitle || dealer.description}
          </p>
          <form
            action={`/site/${dealer.slug}/search`}
            className="mt-8 grid gap-2 rounded-xl bg-white p-3 text-[var(--ms-ink)] shadow-lg md:grid-cols-[1.2fr_1fr_1fr_auto]"
          >
            <CityFilterSelect
              name="city"
              value=""
              extraCities={[dealer.city, ...listings.map((l) => l.city)]}
              className="h-11 rounded-md border border-[var(--border)] bg-white px-3 text-sm"
            />
            <input name="locality" placeholder="Locality" className="h-11 rounded-md border border-[var(--border)] px-3 text-sm" />
            <select name="listing_type" className="h-11 rounded-md border border-[var(--border)] px-3 text-sm" defaultValue="buy">
              <option value="buy">Buy</option>
              <option value="rent">Rent</option>
              <option value="lease">Lease</option>
            </select>
            <button type="submit" className="h-11 rounded-md bg-[var(--ms-accent)] px-5 text-sm font-semibold text-white">
              Search
            </button>
          </form>
          <div className="mt-6 flex flex-wrap gap-3 text-sm">
            <Link href={`/site/${dealer.slug}/search?listing_type=buy`} className="rounded-md bg-white/15 px-4 py-1.5">Buy ({buy})</Link>
            <Link href={`/site/${dealer.slug}/search?listing_type=rent`} className="rounded-md bg-white/15 px-4 py-1.5">Rent ({rent})</Link>
            <Link href={`/site/${dealer.slug}/search?category=commercial`} className="rounded-md bg-white/15 px-4 py-1.5">Commercial ({commercial})</Link>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-12">
        <div className="mb-6 flex items-end justify-between">
          <h2 className="font-display text-3xl">Featured properties</h2>
          <Link
            href={`/site/${dealer.slug}/search`}
            className="text-sm font-medium text-[var(--ms-primary)] hover:underline"
          >
            View all
          </Link>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {(featured.length ? featured : listings.slice(0, 6)).map((l) => (
            <ListingCard key={l.id} listing={l} slug={dealer.slug} variant="marketplace" />
          ))}
        </div>
      </section>

      <WhyChooseUsSection dealer={dealer} tone="light" />

      <section className="border-y border-[var(--border)] bg-white py-12">
        <div className="mx-auto max-w-6xl px-5">
          <h2 className="font-display text-3xl">Popular localities</h2>
          <div className="mt-5 flex flex-wrap gap-2">
            {localities.map((loc) => (
              <Link
                key={loc}
                href={`/site/${dealer.slug}/search?locality=${encodeURIComponent(loc)}`}
                className="rounded-md border border-[var(--border)] px-4 py-2 text-sm hover:border-[var(--ms-primary)]"
              >
                {loc}
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-12">
        <div className="mb-6 flex items-end justify-between gap-3">
          <h2 className="font-display text-3xl">Recently added</h2>
          <Link
            href={`/site/${dealer.slug}/search`}
            className="text-sm font-medium text-[var(--ms-primary)] hover:underline"
          >
            View all
          </Link>
        </div>
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {latest.map((l) => (
            <ListingCard key={l.id} listing={l} slug={dealer.slug} variant="marketplace" />
          ))}
        </div>
        <div className="mt-10">
          <CtaBar
            accountId={dealer.account_id}
            slug={dealer.slug}
            phone={phone}
            businessName={dealer.business_name}
          />
        </div>
      </section>

      <section id="contact" className="bg-white py-14">
        <div className="mx-auto max-w-6xl px-5">
          <DealerContactSection dealer={dealer} />
        </div>
      </section>
    </div>
  );
}
