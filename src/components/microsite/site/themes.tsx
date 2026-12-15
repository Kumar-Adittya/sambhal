import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { Listing } from "@/lib/types";
import { cn } from "@/lib/utils";
import type { SectionKey } from "../site-model";
import {
  Avatar,
  CategoriesBlock,
  ContactBlock,
  FaqBlock,
  InsightsBlock,
  LocalitiesBlock,
  MapBlock,
  ProjectsBlock,
  Section,
  SectionHead,
  ServicesBlock,
  SiteFooter,
  SiteHeader,
  TeamBlock,
  TestimonialsBlock,
  WhyBlock,
  Wrap,
  type Look,
} from "./blocks";
import { ContactActions } from "./contact-actions";
import { HeroSearch } from "./hero-search";
import { ListingExplorer } from "./listing-explorer";
import { CardGrid, PropertyCard } from "./property-card";
import { SiteImage } from "./site-image";
import type { SiteCtx } from "./site-context";

const LOOK: Record<SiteCtx["theme"], Look> = { luxury: "editorial", marketplace: "exchange", professional: "partner" };

function plural(n: number, one: string, many: string) {
  return `${n} ${n === 1 ? one : many}`;
}

/** Real, countable facts only: never invented statistics. */
function trustFacts(ctx: SiteCtx) {
  const facts: { value: string; label: string }[] = [];
  if (ctx.inv.total) facts.push({ value: String(ctx.inv.total), label: ctx.inv.total === 1 ? "live listing" : "live listings" });
  if (ctx.inv.localities.length > 1) facts.push({ value: String(ctx.inv.localities.length), label: "localities" });
  if (ctx.inv.projects.length) facts.push({ value: String(ctx.inv.projects.length), label: ctx.inv.projects.length === 1 ? "project" : "projects" });
  if (/^\d{4}$/.test(ctx.config.established)) facts.push({ value: ctx.config.established, label: "established" });
  return facts;
}

/* ───────────────────────── Editorial Estate ───────────────────────── */

function EditorialHero({ ctx }: { ctx: SiteCtx }) {
  const { dealer, config } = ctx;
  const withSearch = ctx.visible.includes("search") && ctx.inv.total > 0;
  const eyebrow = config.hero_eyebrow || (dealer.city ? `Residences in ${dealer.city}` : "Selected residences");
  const image = ctx.heroImage;
  return (
    <section id="hero" className="relative isolate flex min-h-[88svh] flex-col bg-[var(--ms-deep)]">
      <SiteHeader ctx={ctx} look="editorial" overlay />
      {image ? (
        <div className="ms-hero-media absolute inset-0 -z-10 overflow-hidden">
          <SiteImage src={image} alt="" priority sizes="100vw" focus={config.hero_focus} />
          <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-black/35" />
        </div>
      ) : null}
      <Wrap look="editorial" className="mt-auto pb-14 pt-32 md:pb-20">
        <div className="ms-hero-in max-w-3xl">
          <p className="text-xs font-semibold uppercase tracking-[0.28em] text-white/85">{eyebrow}</p>
          <h1 className="mt-5 text-balance font-display text-[2.6rem] leading-[1.04] text-white md:text-7xl">
            {dealer.hero_title || dealer.business_name}
          </h1>
          {dealer.hero_subtitle ? <p className="mt-6 max-w-xl text-lg leading-relaxed text-white/85">{dealer.hero_subtitle}</p> : null}
        </div>
        {withSearch ? (
          <HeroSearch action={`${ctx.base}/search`} facets={ctx.facets} look="bar" className="ms-hero-in mt-10 max-w-3xl" />
        ) : (
          <div className="ms-hero-in mt-10 flex flex-wrap gap-3">
            {ctx.visible.includes("featured") ? (
              <a href="#featured" className="inline-flex h-12 items-center gap-2 bg-white px-6 text-base font-semibold text-[#1b1a17]">
                View the collection <ArrowRight className="h-4 w-4" aria-hidden />
              </a>
            ) : null}
            <a href="#contact" className="inline-flex h-12 items-center border border-white/60 px-6 text-base font-medium text-white hover:bg-white/10">
              Arrange a viewing
            </a>
          </div>
        )}
      </Wrap>
    </section>
  );
}

function EditorialFeatured({ ctx, id, items, eyebrow, title }: { ctx: SiteCtx; id: string; items: Listing[]; eyebrow: string; title: string }) {
  const list = items.slice(0, ctx.config.listing_limit);
  const [lead, ...rest] = list;
  return (
    <Section id={id} look="editorial">
      <SectionHead
        look="editorial"
        eyebrow={eyebrow}
        title={title}
        action={ctx.inv.total > list.length ? { href: `${ctx.base}/search`, label: `All ${ctx.inv.total} properties` } : null}
      />
      {list.length === 1 ? (
        <div className="ms-reveal mx-auto max-w-3xl">
          <PropertyCard listing={lead} base={ctx.base} look="editorial" shape="landscape" />
        </div>
      ) : (
        <div className="ms-reveal grid gap-x-8 gap-y-14 lg:grid-cols-12">
          <PropertyCard listing={lead} base={ctx.base} look="editorial" shape="landscape" className="lg:col-span-7" priority />
          <div className="grid gap-x-8 gap-y-14 sm:grid-cols-2 lg:col-span-5 lg:grid-cols-1">
            {rest.slice(0, 2).map((l) => (
              <PropertyCard key={l.id} listing={l} base={ctx.base} look="editorial" shape="landscape" />
            ))}
          </div>
          {rest.length > 2 ? (
            <div className="-mx-5 flex snap-x gap-x-6 overflow-x-auto px-5 pb-2 sm:mx-0 sm:grid sm:grid-cols-2 sm:gap-x-8 sm:gap-y-14 sm:overflow-visible sm:px-0 lg:col-span-12 lg:grid-cols-3 [&>*]:w-[82%] [&>*]:shrink-0 [&>*]:snap-start sm:[&>*]:w-auto">
              {rest.slice(2).map((l) => (
                <PropertyCard key={l.id} listing={l} base={ctx.base} look="editorial" shape={ctx.shape} />
              ))}
            </div>
          ) : null}
        </div>
      )}
    </Section>
  );
}

function EditorialAbout({ ctx }: { ctx: SiteCtx }) {
  const { dealer } = ctx;
  const [lede, ...more] = ctx.about.split(/(?<=\.)\s+/);
  const portrait = dealer.profile_photo_url || ctx.heroImages[1] || null;
  const facts = trustFacts(ctx);
  return (
    <Section id="about" look="editorial" tone="soft">
      <div className="grid items-center gap-12 md:grid-cols-[0.85fr_1.15fr] md:gap-20">
        <div className="ms-reveal relative aspect-[4/5] overflow-hidden bg-[var(--ms-line)]">
          {portrait ? (
            <SiteImage src={portrait} alt={dealer.profile_photo_url ? dealer.owner_name : ""} sizes="(max-width:768px) 100vw, 40vw" />
          ) : (
            <div className="absolute inset-0 flex items-center justify-center font-display text-7xl text-[var(--ms-muted)]">
              {dealer.business_name.charAt(0)}
            </div>
          )}
        </div>
        <div className="ms-reveal">
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[var(--ms-accent-text)]">About {dealer.business_name}</p>
          <p className="mt-6 text-balance font-display text-2xl leading-snug text-[var(--ms-ink)] md:text-[2.15rem]">{lede}</p>
          {more.length ? <p className="mt-6 max-w-xl text-base leading-relaxed text-[var(--ms-muted)]">{more.join(" ")}</p> : null}
          <p className="mt-8 text-sm text-[var(--ms-ink)]">
            <span className="font-display text-lg">{dealer.owner_name}</span>
            <span className="text-[var(--ms-muted)]"> · {dealer.business_name}</span>
          </p>
          {facts.length ? (
            <dl className="mt-10 grid grid-cols-2 gap-6 border-t border-[var(--ms-line)] pt-6 sm:grid-cols-4">
              {facts.map((f) => (
                <div key={f.label}>
                  <dd className="font-display text-3xl text-[var(--ms-ink)]">{f.value}</dd>
                  <dt className="mt-1 text-sm text-[var(--ms-muted)]">{f.label}</dt>
                </div>
              ))}
            </dl>
          ) : null}
        </div>
      </div>
    </Section>
  );
}

/* ───────────────────────── Property Exchange ───────────────────────── */

function ExchangeHero({ ctx }: { ctx: SiteCtx }) {
  const { dealer, inv, config } = ctx;
  const withSearch = ctx.visible.includes("search") && inv.total > 0;
  const stats = [
    inv.total && { v: inv.total, l: "properties" },
    inv.sale && { v: inv.sale, l: "for sale" },
    inv.rent && { v: inv.rent, l: "for rent or lease" },
    inv.localities.length > 1 && { v: inv.localities.length, l: "localities" },
  ].filter(Boolean) as { v: number; l: string }[];
  return (
    <>
      <SiteHeader ctx={ctx} look="exchange" />
      <section id="hero" className="border-b border-[var(--ms-line)] bg-[var(--ms-surface)]">
        <Wrap look="exchange" className="grid gap-10 py-10 md:py-14 lg:grid-cols-[1fr_380px] lg:items-center">
          <div className="ms-hero-in min-w-0">
            {config.hero_eyebrow ? (
              <p className="text-sm font-semibold text-[var(--ms-primary-text)]">{config.hero_eyebrow}</p>
            ) : null}
            <h1 className="mt-2 max-w-3xl text-balance font-display text-3xl leading-tight text-[var(--ms-ink)] md:text-[2.75rem]">
              {dealer.hero_title || `Properties in ${dealer.city || "your city"}`}
            </h1>
            {dealer.hero_subtitle ? <p className="mt-3 max-w-2xl text-lg text-[var(--ms-muted)]">{dealer.hero_subtitle}</p> : null}
            {withSearch ? (
              <HeroSearch
                action={`${ctx.base}/search`}
                facets={ctx.facets}
                look="panel"
                className="mt-8 rounded-xl border border-[var(--ms-line)] bg-[var(--ms-bg)] p-4 md:p-5"
              />
            ) : (
              <ContactActions
                accountId={dealer.account_id}
                slug={dealer.slug}
                phone={ctx.phone}
                whatsapp={ctx.whatsapp}
                businessName={dealer.business_name}
                look="exchange"
                show={["visit", "whatsapp", "callback"]}
                className="mt-8"
              />
            )}
            {stats.length ? (
              <ul className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-sm text-[var(--ms-muted)]">
                {stats.map((s) => (
                  <li key={s.l}>
                    <span className="font-semibold text-[var(--ms-ink)]">{s.v}</span> {s.l}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
          {ctx.heroImage ? (
            <div className="ms-hero-in relative hidden aspect-[4/5] overflow-hidden rounded-xl bg-[var(--ms-soft)] lg:block">
              <SiteImage src={ctx.heroImage} alt="" priority sizes="380px" focus={config.hero_focus} />
            </div>
          ) : null}
        </Wrap>
      </section>
    </>
  );
}

function ExchangeRow({ ctx, id, items, title }: { ctx: SiteCtx; id: string; items: Listing[]; title: string }) {
  // Rows of four on desktop: show one or two full rows.
  const list = items.slice(0, ctx.config.listing_limit >= 8 && items.length >= 8 ? 8 : 4);
  return (
    <Section id={id} look="exchange">
      <SectionHead look="exchange" title={title} action={{ href: `${ctx.base}/search`, label: "See all" }} />
      <div className="ms-reveal -mx-5 flex snap-x gap-4 overflow-x-auto px-5 pb-2 md:mx-0 md:grid md:grid-cols-2 md:overflow-visible md:px-0 lg:grid-cols-4">
        {list.map((l, i) => (
          <PropertyCard key={l.id} listing={l} base={ctx.base} look="exchange" shape={ctx.shape} priority={i < 2} className="w-[80%] shrink-0 snap-start sm:w-[45%] md:w-auto" />
        ))}
      </div>
    </Section>
  );
}

function ExchangeAbout({ ctx }: { ctx: SiteCtx }) {
  const { dealer } = ctx;
  return (
    <Section id="about" look="exchange" tone="surface">
      <div className="ms-reveal grid gap-8 rounded-xl border border-[var(--ms-line)] p-6 md:grid-cols-[auto_1fr] md:p-8">
        <Avatar name={dealer.owner_name || dealer.business_name} photo={dealer.profile_photo_url} className="h-20 w-20 rounded-xl text-2xl" />
        <div>
          <h2 className="font-display text-2xl text-[var(--ms-ink)]">About {dealer.business_name}</h2>
          <p className="mt-3 max-w-3xl whitespace-pre-line text-base leading-relaxed text-[var(--ms-muted)]">{ctx.about}</p>
          <p className="mt-4 text-sm text-[var(--ms-ink)]">
            {dealer.owner_name}
            {ctx.config.established ? <span className="text-[var(--ms-muted)]"> · Since {ctx.config.established}</span> : null}
          </p>
        </div>
      </div>
    </Section>
  );
}

/* ───────────────────────── Local Property Partner ───────────────────────── */

function PartnerHero({ ctx }: { ctx: SiteCtx }) {
  const { dealer, config } = ctx;
  const facts = trustFacts(ctx);
  const eyebrow = config.hero_eyebrow || (dealer.city ? `Your property partner in ${dealer.city}` : "Your local property partner");
  return (
    <>
      <SiteHeader ctx={ctx} look="partner" />
      <section id="hero" className="overflow-hidden">
        <Wrap look="partner" className="grid items-center gap-12 py-12 md:py-20 lg:grid-cols-[1.05fr_0.95fr]">
          <div className="ms-hero-in">
            <p className="inline-flex items-center gap-2 rounded-full bg-[var(--ms-soft)] px-4 py-1.5 text-sm font-medium text-[var(--ms-ink)]">
              <span className="h-2 w-2 rounded-full bg-[var(--ms-accent)]" aria-hidden />
              {eyebrow}
            </p>
            <h1 className="mt-6 text-balance font-display text-4xl leading-[1.1] text-[var(--ms-ink)] md:text-[3.4rem]">
              {dealer.hero_title || `Buy, sell or rent with ${dealer.business_name}`}
            </h1>
            {dealer.hero_subtitle ? <p className="mt-5 max-w-xl text-lg leading-relaxed text-[var(--ms-muted)]">{dealer.hero_subtitle}</p> : null}
            <ContactActions
              accountId={dealer.account_id}
              slug={dealer.slug}
              phone={ctx.phone}
              whatsapp={ctx.whatsapp}
              businessName={dealer.business_name}
              look="partner"
              show={["visit", "whatsapp", "call"]}
              className="mt-8"
            />
            {facts.length ? (
              <dl className="mt-10 flex flex-wrap gap-x-10 gap-y-4">
                {facts.map((f) => (
                  <div key={f.label}>
                    <dd className="font-display text-3xl text-[var(--ms-ink)]">{f.value}</dd>
                    <dt className="text-sm text-[var(--ms-muted)]">{f.label}</dt>
                  </div>
                ))}
              </dl>
            ) : null}
          </div>
          <div className="ms-hero-in relative">
            <div className="relative aspect-[4/5] overflow-hidden rounded-[2rem] bg-[var(--ms-soft)] sm:aspect-[5/5] lg:aspect-[4/5]">
              <SiteImage src={ctx.heroImage} alt="" priority sizes="(max-width:1024px) 100vw, 45vw" focus={config.hero_focus} />
            </div>
            <div className="absolute -bottom-6 left-4 right-4 flex items-center gap-4 rounded-2xl bg-[var(--ms-surface)] p-4 shadow-[0_16px_40px_-20px_rgba(42,36,29,0.45)] sm:left-auto sm:right-6 sm:w-80">
              <Avatar name={dealer.owner_name} photo={dealer.profile_photo_url} className="h-14 w-14 rounded-full text-lg" />
              <div className="min-w-0">
                <p className="truncate font-display text-lg text-[var(--ms-ink)]">{dealer.owner_name}</p>
                <p className="truncate text-sm text-[var(--ms-muted)]">{dealer.business_name}</p>
              </div>
            </div>
          </div>
        </Wrap>
      </section>
    </>
  );
}

function PartnerAbout({ ctx }: { ctx: SiteCtx }) {
  const { dealer } = ctx;
  return (
    <Section id="about" look="partner" tone="surface">
      <div className="grid gap-10 md:grid-cols-[0.9fr_1.1fr] md:gap-16">
        <SectionHead look="partner" eyebrow="About us" title={`Hello, we're ${dealer.business_name}`} className="mb-0" />
        <div className="ms-reveal">
          <p className="whitespace-pre-line text-lg leading-relaxed text-[var(--ms-ink)]">{ctx.about}</p>
          <div className="mt-8 flex items-center gap-4">
            <Avatar name={dealer.owner_name} photo={dealer.profile_photo_url} className="h-12 w-12 rounded-full text-sm" />
            <p className="text-sm">
              <span className="block font-semibold text-[var(--ms-ink)]">{dealer.owner_name}</span>
              <span className="text-[var(--ms-muted)]">
                Founder{ctx.config.established ? `, since ${ctx.config.established}` : ""}
              </span>
            </p>
          </div>
        </div>
      </div>
    </Section>
  );
}

/* ───────────────────────── composition ───────────────────────── */

function renderSection(key: SectionKey, ctx: SiteCtx, look: Look) {
  const featured = ctx.inv.featured;
  const latest = ctx.inv.latest;
  switch (key) {
    case "hero":
      return null; // rendered first, with the header
    case "search":
      if (look !== "partner") return null; // lives inside the hero for these themes
      return (
        <Section id="search" look={look} tone="soft" className="py-10 md:py-12">
          <h2 className="mb-4 font-display text-2xl text-[var(--ms-ink)]">Find a property</h2>
          <HeroSearch action={`${ctx.base}/search`} facets={ctx.facets} look="inline" />
        </Section>
      );
    case "categories":
      return <CategoriesBlock ctx={ctx} look={look} />;
    case "featured":
      if (look === "editorial") return <EditorialFeatured ctx={ctx} id="featured" items={featured} eyebrow="The collection" title="Selected properties" />;
      if (look === "exchange") return <ExchangeRow ctx={ctx} id="featured" items={featured} title="Featured properties" />;
      return (
        <Section id="featured" look={look}>
          <SectionHead look={look} eyebrow="Handpicked" title="Properties we recommend right now" action={{ href: `${ctx.base}/search`, label: `See all ${ctx.inv.total}` }} />
          <CardGrid count={Math.min(featured.length, ctx.config.listing_limit)} className="ms-reveal" scrollOnPhone>
            {featured.slice(0, ctx.config.listing_limit).map((l) => (
              <PropertyCard key={l.id} listing={l} base={ctx.base} look="partner" shape={ctx.shape} />
            ))}
          </CardGrid>
        </Section>
      );
    case "latest":
      if (look === "editorial") return <EditorialFeatured ctx={ctx} id="latest" items={latest} eyebrow="Just listed" title="New to the market" />;
      if (look === "exchange") return <ExchangeRow ctx={ctx} id="latest" items={latest} title="Newly listed" />;
      return (
        <Section id="latest" look={look}>
          <SectionHead look={look} eyebrow="New" title="Just listed" />
          <CardGrid count={Math.min(latest.length, ctx.config.listing_limit)} className="ms-reveal" scrollOnPhone>
            {latest.slice(0, ctx.config.listing_limit).map((l) => (
              <PropertyCard key={l.id} listing={l} base={ctx.base} look="partner" shape={ctx.shape} />
            ))}
          </CardGrid>
        </Section>
      );
    case "all":
      return (
        <Section id="all" look={look} tone={look === "partner" ? "surface" : "default"}>
          <SectionHead
            look={look}
            eyebrow={look === "exchange" ? undefined : "Available now"}
            title={look === "exchange" ? `All properties (${ctx.inv.total})` : look === "partner" ? "Everything we're handling" : "All properties"}
          />
          <ListingExplorer
            // Newest first, so it doesn't repeat the Featured section's order.
            listings={ctx.inv.latest}
            base={ctx.base}
            look={look}
            shape={ctx.shape}
            limit={look === "exchange" ? Math.max(8, ctx.config.listing_limit) : ctx.config.listing_limit}
          />
        </Section>
      );
    case "localities":
      return <LocalitiesBlock ctx={ctx} look={look} />;
    case "projects":
      return <ProjectsBlock ctx={ctx} look={look} />;
    case "about":
      if (look === "editorial") return <EditorialAbout ctx={ctx} />;
      if (look === "exchange") return <ExchangeAbout ctx={ctx} />;
      return <PartnerAbout ctx={ctx} />;
    case "team":
      return <TeamBlock ctx={ctx} look={look} />;
    case "services":
      return <ServicesBlock ctx={ctx} look={look} />;
    case "why":
      return <WhyBlock ctx={ctx} look={look} />;
    case "testimonials":
      return <TestimonialsBlock ctx={ctx} look={look} />;
    case "insights":
      return <InsightsBlock ctx={ctx} look={look} />;
    case "faq":
      return <FaqBlock ctx={ctx} look={look} />;
    case "contact":
      return <ContactBlock ctx={ctx} look={look} />;
    case "maps":
      return <MapBlock ctx={ctx} look={look} />;
  }
}

/** The public home page for any theme. Also rendered inside the builder's live preview. */
export function MicrositeHome({ ctx }: { ctx: SiteCtx }) {
  const look = LOOK[ctx.theme];
  const Hero = look === "editorial" ? EditorialHero : look === "exchange" ? ExchangeHero : PartnerHero;
  const empty = ctx.inv.total === 0;
  return (
    <div className={cn("ms-page overflow-x-clip bg-[var(--ms-bg)] text-[var(--ms-ink)]")}>
      <a href="#contact" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded focus:bg-white focus:px-4 focus:py-2">
        Skip to contact
      </a>
      <Hero ctx={ctx} />
      <main>
        {empty ? (
          <Section id="no-listings" look={look} tone="soft" className="py-12 md:py-14">
            <div className="flex flex-wrap items-center justify-between gap-6">
              <div>
                <h2 className="font-display text-2xl text-[var(--ms-ink)]">New listings are on the way</h2>
                <p className="mt-2 max-w-xl text-base text-[var(--ms-muted)]">
                  Tell {ctx.dealer.business_name} what you are looking for and they will share matching properties first.
                </p>
              </div>
              <Link href="#contact" className="inline-flex h-12 items-center gap-2 rounded-md bg-[var(--ms-primary)] px-6 text-base font-semibold text-[var(--ms-on-primary)]">
                Share your requirement <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
            </div>
          </Section>
        ) : null}
        {ctx.visible.map((key) => (
          <div key={key} data-section={key}>
            {renderSection(key, ctx, look)}
          </div>
        ))}
      </main>
      <SiteFooter ctx={ctx} look={look} />
    </div>
  );
}

export { LOOK, plural };
