import Image from "next/image";
import Link from "next/link";
import type { Listing, PublicDealer } from "@/lib/types";
import { CtaBar } from "../cta-bar";
import { DealerContactSection, dealerPhone } from "../dealer-contact";
import { ListingCard } from "../listing-card";

export function LuxuryTemplate({
  dealer,
  listings,
}: {
  dealer: PublicDealer;
  listings: Listing[];
}) {
  const featured = listings.filter((l) => l.featured).slice(0, 3);
  const collection = featured.length ? featured : listings.slice(0, 3);
  const hero =
    dealer.banner_images?.[0] ||
    listings[0]?.images?.[0] ||
    "https://images.unsplash.com/photo-1613490493576-7fde63acd811?w=1600&q=80";
  const phone = dealerPhone(dealer);
  const testimonials = dealer.testimonials || [];
  const why = dealer.why_choose_us || [];

  return (
    <div className="bg-[#0a0a0a] text-[#f4efe6]">
      <header className="absolute inset-x-0 top-0 z-20 flex items-center justify-between px-5 py-5 md:px-10">
        <div>
          <p className="font-display text-2xl tracking-wide text-white md:text-3xl">
            {dealer.business_name}
          </p>
          <p className="text-xs uppercase tracking-[0.25em] text-[var(--ms-accent)]">
            {dealer.city || "Private residences"}
          </p>
        </div>
        <nav className="hidden gap-6 text-sm text-white/80 md:flex">
          <a href="#collections" className="hover:text-white">
            Collections
          </a>
          <a href="#agent" className="hover:text-white">
            Advisor
          </a>
          <a href="#contact" className="hover:text-white">
            Contact
          </a>
          <Link href={`/site/${dealer.slug}/search`} className="hover:text-white">
            Search
          </Link>
        </nav>
      </header>

      <section className="relative min-h-[100svh] overflow-hidden">
        <Image
          src={hero}
          alt=""
          fill
          priority
          className="object-cover"
          sizes="100vw"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-black/55 via-black/35 to-[#0a0a0a]" />
        <div className="relative z-10 flex min-h-[100svh] flex-col justify-end px-5 pb-16 pt-28 md:px-10 md:pb-24">
          <p className="animate-rise text-xs uppercase tracking-[0.35em] text-[var(--ms-accent)]">
            Curated residences
          </p>
          <h1 className="animate-rise mt-4 max-w-3xl font-display text-4xl leading-tight text-white md:text-6xl lg:text-7xl">
            {dealer.hero_title || "Homes that feel like quiet luxury"}
          </h1>
          <p className="animate-rise mt-5 max-w-xl text-base text-white/80 md:text-lg">
            {dealer.hero_subtitle || dealer.description}
          </p>
          <div className="animate-rise mt-8 max-w-3xl">
            <CtaBar
              accountId={dealer.account_id}
              slug={dealer.slug}
              phone={phone}
              businessName={dealer.business_name}
            />
          </div>
        </div>
      </section>

      <section id="collections" className="px-5 py-20 md:px-10">
        <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs uppercase tracking-[0.3em] text-[var(--ms-accent)]">Featured</p>
            <h2 className="mt-2 font-display text-3xl md:text-4xl">Signature collections</h2>
          </div>
          <Link
            href={`/site/${dealer.slug}/search`}
            className="text-sm text-[var(--ms-accent)] underline-offset-4 hover:underline"
          >
            View all residences
          </Link>
        </div>
        <div className="grid gap-6 md:grid-cols-3">
          {collection.map((listing) => (
            <ListingCard key={listing.id} listing={listing} slug={dealer.slug} variant="luxury" />
          ))}
        </div>
      </section>

      <section id="agent" className="border-y border-white/10 px-5 py-20 md:px-10">
        <div className="mx-auto grid max-w-5xl items-center gap-10 md:grid-cols-[0.9fr_1.1fr]">
          <div className="relative aspect-[4/5] overflow-hidden bg-neutral-900">
            <Image
              src={
                dealer.profile_photo_url ||
                dealer.banner_images?.[1] ||
                "https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?w=900&q=80"
              }
              alt={dealer.owner_name}
              fill
              className="object-cover"
              sizes="(max-width:768px) 100vw, 40vw"
            />
          </div>
          <div>
            <p className="text-xs uppercase tracking-[0.3em] text-[var(--ms-accent)]">Your advisor</p>
            <h2 className="mt-3 font-display text-4xl">{dealer.owner_name}</h2>
            <p className="mt-2 text-sm text-white/60">{dealer.business_name}</p>
            <p className="mt-6 max-w-lg text-base leading-relaxed text-white/75">
              {dealer.about_text || dealer.description}
            </p>
            {why.length > 0 && (
              <ul className="mt-8 space-y-3">
                {why.map((item) => (
                  <li key={item} className="flex items-start gap-3 text-sm text-white/80">
                    <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--ms-accent)]" />
                    {item}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>

      {testimonials.length > 0 && (
        <section className="px-5 py-20 md:px-10">
          <p className="text-xs uppercase tracking-[0.3em] text-[var(--ms-accent)]">Testimonials</p>
          <h2 className="mt-2 font-display text-3xl md:text-4xl">Quiet confidence, shared</h2>
          <div className="mt-10 grid gap-6 md:grid-cols-2">
            {testimonials.map((t) => (
              <blockquote
                key={t.name + t.text}
                className="border border-white/10 bg-white/[0.03] p-6 md:p-8"
              >
                <p className="font-display text-xl leading-relaxed text-white/90">&ldquo;{t.text}&rdquo;</p>
                <footer className="mt-5 text-sm text-[var(--ms-accent)]">
                  {t.name}
                  {t.city ? ` · ${t.city}` : ""}
                </footer>
              </blockquote>
            ))}
          </div>
        </section>
      )}

      <section id="contact" className="border-t border-white/10 px-5 py-20 md:px-10">
        <div className="luxury-contact [&_.font-display]:text-[#f4efe6] [&_h2]:text-[#f4efe6] [&_p]:text-white/70 [&_label]:text-white/80 [&_input]:border-white/20 [&_input]:bg-white/5 [&_input]:text-white [&_textarea]:border-white/20 [&_textarea]:bg-white/5 [&_textarea]:text-white [&_select]:border-white/20 [&_select]:bg-[#141414] [&_select]:text-white [&_.rounded-xl]:border-white/10 [&_.rounded-xl]:bg-white/[0.04] [&_.rounded-xl]:shadow-none">
          <DealerContactSection dealer={dealer} />
        </div>
      </section>

      <footer className="border-t border-white/10 px-5 py-8 text-center text-xs text-white/40 md:px-10">
        © {new Date().getFullYear()} {dealer.business_name}. Powered by Sambhaal.
      </footer>
    </div>
  );
}
