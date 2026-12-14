import Image from "next/image";
import Link from "next/link";
import type { Listing, PublicDealer } from "@/lib/types";
import { CtaBar } from "../cta-bar";
import { DealerContactSection, dealerPhone } from "../dealer-contact";
import { ListingCard } from "../listing-card";
import { SiteBrand } from "../site-brand";
import { WhyChooseUsSection } from "../why-choose-us";

export function ProfessionalTemplate({
  dealer,
  listings,
}: {
  dealer: PublicDealer;
  listings: Listing[];
}) {
  const phone = dealerPhone(dealer);
  const residential = listings.filter((l) => l.category === "residential").slice(0, 4);
  const commercial = listings.filter((l) => l.category === "commercial").slice(0, 4);
  const testimonials = dealer.testimonials || [];
  const hero =
    dealer.banner_images?.[0] ||
    listings[0]?.images?.[0] ||
    "https://images.unsplash.com/photo-1560518883-ce09059eeffa?w=1400&q=80";

  return (
    <div className="bg-[#f4f1eb] text-[var(--ms-ink)]">
      {dealer.is_demo ? (
        <div className="bg-[#0F3D2E] px-4 py-2 text-center text-xs text-white">
          Demonstration microsite — inventory and contacts are fictional sample data.
        </div>
      ) : null}
      <header className="border-b border-[var(--border)] bg-[#fcfbf8]">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4">
          <SiteBrand
            name={dealer.business_name}
            logoUrl={dealer.logo_url}
            subtitle={dealer.city ? `Property dealer · ${dealer.city}` : "Property dealer"}
          />
          <div className="hidden items-center gap-4 text-sm md:flex">
            <a href="#about">About</a>
            <a href="#listings">Listings</a>
            <Link href={`/site/${dealer.slug}/search`}>Search</Link>
            <a href="#contact" className="rounded-md bg-[var(--ms-primary)] px-3 py-1.5 text-white">
              Contact
            </a>
          </div>
        </div>
      </header>

      <section className="relative overflow-hidden">
        <div className="absolute inset-0">
          <Image src={hero} alt="" fill className="object-cover" priority sizes="100vw" />
          <div className="absolute inset-0 bg-[linear-gradient(105deg,rgba(15,61,46,0.92)_0%,rgba(15,61,46,0.72)_45%,rgba(15,61,46,0.35)_100%)]" />
        </div>
        <div className="relative mx-auto grid max-w-6xl gap-8 px-5 py-16 md:grid-cols-[1.1fr_0.9fr] md:py-24">
          <div className="text-white">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[var(--ms-accent)]">
              Local expertise
            </p>
            <h1 className="mt-3 font-display text-4xl leading-tight md:text-5xl">
              {dealer.hero_title || "Your neighbourhood property expert"}
            </h1>
            <p className="mt-4 max-w-xl text-white/85">
              {dealer.hero_subtitle || dealer.description}
            </p>
            <div className="mt-8">
              <CtaBar
                accountId={dealer.account_id}
                slug={dealer.slug}
                phone={phone}
                businessName={dealer.business_name}
              />
            </div>
          </div>
          <div id="about" className="rounded-2xl bg-[#fcfbf8]/95 p-6 shadow-lg backdrop-blur">
            <p className="text-xs uppercase tracking-[0.2em] text-[var(--ms-accent)]">Meet the dealer</p>
            <h2 className="mt-2 font-display text-3xl text-[var(--ms-primary)]">{dealer.owner_name}</h2>
            <p className="mt-3 text-sm leading-relaxed text-[var(--muted-foreground)]">
              {dealer.about_text || dealer.description}
            </p>
          </div>
        </div>
      </section>

      <WhyChooseUsSection dealer={dealer} tone="light" />

      <section className="mx-auto max-w-6xl px-5 py-12">
        <h2 className="font-display text-3xl">Property categories</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {[
            ["Residential buy", "listing_type=buy&category=residential"],
            ["Residential rent", "listing_type=rent&category=residential"],
            ["Commercial", "category=commercial"],
          ].map(([label, qs]) => (
            <Link
              key={label}
              href={`/site/${dealer.slug}/search?${qs}`}
              className="rounded-xl border border-[var(--border)] bg-white px-4 py-5 font-medium hover:border-[var(--ms-primary)]"
            >
              {label}
            </Link>
          ))}
        </div>
      </section>

      <section id="listings" className="mx-auto max-w-6xl space-y-10 px-5 pb-12">
        <div>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h2 className="font-display text-3xl">Residential listings</h2>
            <Link
              href={`/site/${dealer.slug}/search?category=residential`}
              className="text-sm font-medium text-[var(--ms-primary)] hover:underline"
            >
              View all
            </Link>
          </div>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            {residential.map((l) => (
              <ListingCard key={l.id} listing={l} slug={dealer.slug} variant="professional" />
            ))}
          </div>
        </div>
        {commercial.length > 0 && (
          <div>
            <div className="flex flex-wrap items-end justify-between gap-3">
              <h2 className="font-display text-3xl">Commercial listings</h2>
              <Link
                href={`/site/${dealer.slug}/search?category=commercial`}
                className="text-sm font-medium text-[var(--ms-primary)] hover:underline"
              >
                View all
              </Link>
            </div>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              {commercial.map((l) => (
                <ListingCard key={l.id} listing={l} slug={dealer.slug} variant="professional" />
              ))}
            </div>
          </div>
        )}
        {listings.length > 0 ? (
          <div className="text-center">
            <Link
              href={`/site/${dealer.slug}/search`}
              className="inline-flex rounded-md border border-[var(--ms-primary)] px-5 py-2.5 text-sm font-medium text-[var(--ms-primary)] hover:bg-[var(--ms-primary)] hover:text-white"
            >
              View all properties
            </Link>
          </div>
        ) : null}
      </section>

      {testimonials.length > 0 && (
        <section className="border-y border-[var(--border)] bg-[#fcfbf8] py-12">
          <div className="mx-auto max-w-6xl px-5">
            <h2 className="font-display text-3xl">What clients say</h2>
            <div className="mt-6 grid gap-4 md:grid-cols-2">
              {testimonials.map((t) => (
                <blockquote key={t.name} className="rounded-xl border border-[var(--border)] bg-white p-5">
                  <p className="text-[var(--foreground)]">&ldquo;{t.text}&rdquo;</p>
                  <footer className="mt-3 text-sm text-[var(--ms-accent)]">
                    {t.name}
                    {t.city ? ` · ${t.city}` : ""}
                  </footer>
                </blockquote>
              ))}
            </div>
          </div>
        </section>
      )}

      <section id="contact" className="mx-auto max-w-6xl px-5 py-14">
        <DealerContactSection dealer={dealer} />
      </section>
    </div>
  );
}
