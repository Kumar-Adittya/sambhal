import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  Building,
  Building2,
  Clock,
  Home,
  KeyRound,
  LandPlot,
  Mail,
  MapPin,
  Menu,
  MessageCircle,
  Phone,
  Plus,
  Store,
  Warehouse,
} from "lucide-react";
import { EnquiryForm } from "../lead-forms";
import { cn, isFictionalPhone, whatsappLink } from "@/lib/utils";
import { inrCompact } from "@/lib/ui-format";
import { displayPhone, telHref, titleCase } from "../site-model";
import { ContactActions } from "./contact-actions";
import { SiteImage } from "./site-image";
import { navItems, type SiteCtx } from "./site-context";
import type { SectionKey } from "../site-model";

export type Look = "editorial" | "exchange" | "partner";

/* ───────────────────────── layout primitives ───────────────────────── */

export function Wrap({ look, className, children }: { look: Look; className?: string; children: React.ReactNode }) {
  return (
    <div
      className={cn(
        "mx-auto w-full px-5 md:px-8",
        look === "editorial" && "max-w-[1240px] md:px-10",
        look === "exchange" && "max-w-7xl",
        look === "partner" && "max-w-6xl",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function Section({
  id,
  look,
  tone = "default",
  className,
  children,
}: {
  id: string;
  look: Look;
  tone?: "default" | "soft" | "surface" | "deep";
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      id={id}
      className={cn(
        "ms-section scroll-mt-20",
        look === "editorial" && "py-20 md:py-28",
        look === "exchange" && "py-12 md:py-16",
        look === "partner" && "py-16 md:py-24",
        tone === "soft" && "bg-[var(--ms-soft)]",
        tone === "surface" && "bg-[var(--ms-surface)]",
        tone === "deep" && "bg-[var(--ms-deep)] text-[var(--ms-on-deep)]",
        className,
      )}
    >
      <Wrap look={look}>{children}</Wrap>
    </section>
  );
}

export function SectionHead({
  look,
  eyebrow,
  title,
  intro,
  action,
  dark = false,
  className,
}: {
  look: Look;
  eyebrow?: string;
  title: string;
  intro?: string | null;
  action?: { href: string; label: string } | null;
  dark?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("ms-reveal mb-10 flex flex-wrap items-end justify-between gap-x-8 gap-y-4", look === "exchange" && "mb-6", className)}>
      <div className="max-w-2xl">
        {eyebrow ? (
          <p
            className={cn(
              "text-xs font-semibold uppercase",
              look === "editorial" ? "tracking-[0.22em]" : "tracking-[0.12em]",
              dark ? "text-white/70" : "text-[var(--ms-accent-text)]",
            )}
          >
            {eyebrow}
          </p>
        ) : null}
        <h2
          className={cn(
            "font-display text-balance",
            eyebrow && "mt-3",
            look === "editorial" && "text-3xl leading-[1.1] md:text-5xl",
            look === "exchange" && "text-2xl leading-tight md:text-3xl",
            look === "partner" && "text-3xl leading-tight md:text-4xl",
            dark ? "text-white" : "text-[var(--ms-ink)]",
          )}
        >
          {title}
        </h2>
        {intro ? (
          <p className={cn("mt-4 max-w-xl text-base leading-relaxed", dark ? "text-white/75" : "text-[var(--ms-muted)]")}>{intro}</p>
        ) : null}
      </div>
      {action ? (
        <Link
          href={action.href}
          className={cn(
            "inline-flex items-center gap-1.5 text-sm font-semibold underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ms-primary)]",
            dark ? "text-white" : "text-[var(--ms-ink)]",
          )}
        >
          {action.label}
          <ArrowRight className="h-4 w-4" aria-hidden />
        </Link>
      ) : null}
    </div>
  );
}

/* ───────────────────────── header ───────────────────────── */

const NAV_PREFS: Record<Look, SectionKey[]> = {
  editorial: ["featured", "projects", "about", "localities", "insights", "contact"],
  exchange: ["all", "featured", "localities", "projects", "services", "contact"],
  partner: ["about", "services", "all", "localities", "team", "contact"],
};

export function Brand({ ctx, look, light = false }: { ctx: SiteCtx; look: Look; light?: boolean }) {
  const { dealer } = ctx;
  return (
    <Link href={ctx.base} className="flex min-w-0 items-center gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ms-primary)]">
      {dealer.logo_url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={dealer.logo_url}
          alt=""
          className={cn("h-10 w-auto max-w-[120px] shrink-0 object-contain", light && "rounded bg-white/90 p-1")}
        />
      ) : null}
      <span className="min-w-0">
        <span
          className={cn(
            "block truncate font-display leading-tight",
            look === "editorial" ? "text-xl tracking-wide md:text-2xl" : "text-lg md:text-xl",
            light ? "text-white" : "text-[var(--ms-ink)]",
          )}
        >
          {dealer.business_name}
        </span>
        {dealer.city && look !== "exchange" ? (
          <span className={cn("block truncate text-xs", light ? "text-white/75" : "text-[var(--ms-muted)]", look === "editorial" && "uppercase tracking-[0.2em]")}>
            {look === "partner" ? `Property advisor · ${dealer.city}` : dealer.city}
          </span>
        ) : null}
      </span>
    </Link>
  );
}

export function SiteHeader({ ctx, look, overlay = false }: { ctx: SiteCtx; look: Look; overlay?: boolean }) {
  const links = navItems(ctx, NAV_PREFS[look]).slice(0, look === "exchange" ? 5 : 4);
  const hasListings = ctx.inv.total > 0;
  const phoneHref = !isFictionalPhone(ctx.phone) ? telHref(ctx.phone) : "";
  const light = overlay;

  return (
    <header
      className={cn(
        "z-30 w-full",
        overlay ? "absolute inset-x-0 top-0" : "sticky top-0 border-b border-[var(--ms-line)] bg-[color-mix(in_srgb,var(--ms-bg)_94%,transparent)] backdrop-blur",
      )}
    >
      <Wrap look={look} className={cn("flex items-center justify-between gap-6", look === "exchange" ? "h-16" : "h-20")}>
        <Brand ctx={ctx} look={look} light={light} />
        <nav aria-label="Main" className="hidden items-center gap-7 lg:flex">
          {links.map((l) => (
            <a
              key={l.href}
              href={l.href}
              className={cn(
                "text-sm font-medium underline-offset-8 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ms-primary)]",
                light ? "text-white/90 hover:text-white" : "text-[var(--ms-ink)]",
              )}
            >
              {l.label}
            </a>
          ))}
          {hasListings && !links.some((l) => l.label === "Properties") ? (
            <Link
              href={`${ctx.base}/search`}
              className={cn("text-sm font-medium underline-offset-8 hover:underline", light ? "text-white/90" : "text-[var(--ms-ink)]")}
            >
              All properties
            </Link>
          ) : null}
        </nav>
        <div className="flex items-center gap-2">
          {look !== "editorial" && ctx.phone ? (
            phoneHref ? (
              <a
                href={phoneHref}
                className={cn(
                  "hidden h-10 items-center gap-2 px-4 text-sm font-semibold sm:inline-flex",
                  look === "partner" ? "rounded-full bg-[var(--ms-primary)] text-[var(--ms-on-primary)]" : "rounded-md bg-[var(--ms-primary)] text-[var(--ms-on-primary)]",
                )}
              >
                <Phone className="h-4 w-4" aria-hidden />
                {displayPhone(ctx.phone)}
              </a>
            ) : (
              <span
                className={cn(
                  "hidden h-10 items-center gap-2 px-4 text-sm font-semibold sm:inline-flex",
                  look === "partner" ? "rounded-full" : "rounded-md",
                  "bg-[var(--ms-primary)] text-[var(--ms-on-primary)]",
                )}
              >
                <Phone className="h-4 w-4" aria-hidden />
                {displayPhone(ctx.phone)}
              </span>
            )
          ) : (
            <a
              href={`${ctx.base}#contact`}
              className={cn(
                "hidden h-10 items-center border px-5 text-sm font-medium tracking-wide sm:inline-flex",
                light ? "border-white/60 text-white hover:bg-white hover:text-[#1b1a17]" : "border-[var(--ms-ink)] text-[var(--ms-ink)] hover:bg-[var(--ms-ink)] hover:text-[var(--ms-bg)]",
              )}
            >
              Enquire
            </a>
          )}
          <details className="group relative lg:hidden">
            <summary
              className={cn(
                "flex h-10 w-10 cursor-pointer list-none items-center justify-center rounded-md [&::-webkit-details-marker]:hidden",
                light ? "text-white" : "text-[var(--ms-ink)]",
              )}
              aria-label="Menu"
            >
              <Menu className="h-6 w-6" aria-hidden />
            </summary>
            <div className="absolute right-0 top-12 z-40 w-64 rounded-lg border border-[var(--ms-line)] bg-[var(--ms-surface)] p-2 shadow-xl">
              {links.map((l) => (
                <a key={l.href} href={l.href} className="block rounded-md px-3 py-3 text-base text-[var(--ms-ink)] hover:bg-[var(--ms-soft)]">
                  {l.label}
                </a>
              ))}
              {hasListings ? (
                <Link href={`${ctx.base}/search`} className="block rounded-md px-3 py-3 text-base text-[var(--ms-ink)] hover:bg-[var(--ms-soft)]">
                  All properties
                </Link>
              ) : null}
              {ctx.phone ? (
                <a
                  href={phoneHref || undefined}
                  className="mt-1 flex items-center gap-2 rounded-md bg-[var(--ms-primary)] px-3 py-3 text-base font-semibold text-[var(--ms-on-primary)]"
                >
                  <Phone className="h-4 w-4" aria-hidden />
                  {displayPhone(ctx.phone)}
                </a>
              ) : null}
            </div>
          </details>
        </div>
      </Wrap>
    </header>
  );
}

/* ───────────────────────── categories ───────────────────────── */

function typeIcon(label: string) {
  if (/office|commercial/i.test(label)) return Building2;
  if (/shop|retail|showroom/i.test(label)) return Store;
  if (/warehouse|industrial|factory/i.test(label)) return Warehouse;
  if (/plot|land/i.test(label)) return LandPlot;
  if (/villa|house|bungalow/i.test(label)) return Home;
  if (/floor/i.test(label)) return Building;
  return Building;
}

export function CategoriesBlock({ ctx, look }: { ctx: SiteCtx; look: Look }) {
  const { inv, base } = ctx;
  if (look === "editorial") {
    const rows = inv.purposeTiles.length > 1 ? inv.purposeTiles : inv.typeTiles;
    return (
      <Section id="categories" look={look} tone="surface">
        <div className="grid gap-12 md:grid-cols-[0.8fr_1.2fr]">
          <SectionHead look={look} eyebrow="The collection" title="Explore by what you need" intro={`${inv.total} properties, presented by category.`} />
          <ol className="ms-reveal border-t border-[var(--ms-line)]">
            {rows.map((t, i) => (
              <li key={t.key}>
                <Link
                  href={`${base}/search?${t.href}`}
                  className="group grid grid-cols-[3rem_1fr_auto] items-center gap-4 border-b border-[var(--ms-line)] py-6 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ms-primary)]"
                >
                  <span className="font-display text-lg text-[var(--ms-muted)]">{String(i + 1).padStart(2, "0")}</span>
                  <span className="font-display text-2xl text-[var(--ms-ink)] transition-transform duration-300 group-hover:translate-x-1 md:text-3xl">{t.label}</span>
                  <span className="flex items-center gap-3 text-sm text-[var(--ms-muted)]">
                    {t.count} {t.count === 1 ? "property" : "properties"}
                    <ArrowUpRight className="h-5 w-5 text-[var(--ms-ink)]" aria-hidden />
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </div>
      </Section>
    );
  }

  if (look === "exchange") {
    return (
      <Section id="categories" look={look}>
        <SectionHead look={look} title="Browse by category" action={{ href: `${base}/search`, label: `All ${inv.total} properties` }} />
        {inv.purposeTiles.length > 1 ? (
          <div className="ms-reveal mb-4 grid gap-3 sm:grid-cols-3">
            {inv.purposeTiles.map((t) => {
              const Icon = t.key === "commercial" ? Building2 : t.key === "rent-res" ? KeyRound : Home;
              return (
                <Link
                  key={t.key}
                  href={`${base}/search?${t.href}`}
                  className="group flex items-center gap-4 rounded-lg border border-[var(--ms-line)] bg-[var(--ms-surface)] p-4 transition-colors hover:border-[var(--ms-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ms-primary)]"
                >
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-md bg-[var(--ms-soft)] text-[var(--ms-primary-text)]">
                    <Icon className="h-6 w-6" strokeWidth={1.75} aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-base font-semibold text-[var(--ms-ink)]">{t.label}</span>
                    <span className="block text-sm text-[var(--ms-muted)]">
                      {t.count} {t.count === 1 ? "listing" : "listings"}
                    </span>
                  </span>
                  <ArrowRight className="h-4 w-4 text-[var(--ms-muted)] transition-transform group-hover:translate-x-0.5" aria-hidden />
                </Link>
              );
            })}
          </div>
        ) : null}
        {inv.typeTiles.length > 1 ? (
          <ul className="ms-reveal flex flex-wrap gap-2">
            {inv.typeTiles.map((t) => {
              const Icon = typeIcon(t.label);
              return (
                <li key={t.key}>
                  <Link
                    href={`${base}/search?${t.href}`}
                    className="inline-flex h-10 items-center gap-2 rounded-full border border-[var(--ms-line)] bg-[var(--ms-surface)] px-4 text-sm font-medium text-[var(--ms-ink)] hover:border-[var(--ms-ink)]"
                  >
                    <Icon className="h-4 w-4 text-[var(--ms-muted)]" aria-hidden />
                    {t.label}
                    <span className="text-[var(--ms-muted)]">{t.count}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : null}
      </Section>
    );
  }

  return (
    <Section id="categories" look={look}>
      <SectionHead look={look} eyebrow="What we handle" title="Homes, rentals and spaces" />
      <ul className="ms-reveal flex flex-wrap gap-3">
        {[...inv.purposeTiles, ...inv.typeTiles].map((t) => (
          <li key={t.key}>
            <Link href={`${base}/search?${t.href}`} className="inline-flex h-11 items-center gap-2 rounded-full bg-[var(--ms-surface)] px-5 text-base text-[var(--ms-ink)] shadow-sm hover:bg-[var(--ms-soft)]">
              {t.label} <span className="text-[var(--ms-muted)]">{t.count}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Section>
  );
}

/* ───────────────────────── localities ───────────────────────── */

export function LocalitiesBlock({ ctx, look }: { ctx: SiteCtx; look: Look }) {
  const { inv, base, dealer } = ctx;
  const items = inv.localities.slice(0, look === "exchange" ? 12 : 6);
  const href = (name: string) => `${base}/search?locality=${encodeURIComponent(name)}`;

  if (look === "editorial") {
    return (
      <Section id="localities" look={look}>
        <SectionHead look={look} eyebrow="Neighbourhoods" title={`Where we work${dealer.city ? ` in ${dealer.city}` : ""}`} />
        <div className={cn("ms-reveal -mx-5 flex snap-x gap-5 overflow-x-auto px-5 pb-4 md:mx-0 md:grid md:overflow-visible md:px-0", items.length === 4 ? "md:grid-cols-4" : items.length === 2 ? "md:grid-cols-2" : "md:grid-cols-3")}>
          {items.map((l) => (
            <Link key={l.name} href={href(l.name)} className="group relative block w-[78%] shrink-0 snap-start md:w-auto">
              <div className="relative aspect-[3/4] overflow-hidden bg-[var(--ms-soft)]">
                <SiteImage src={l.cover} alt="" className="transition-transform duration-700 group-hover:scale-[1.03]" />
                <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />
                <div className="absolute inset-x-0 bottom-0 p-6 text-white">
                  <p className="font-display text-2xl leading-tight">{l.name.split(",")[0]}</p>
                  {l.name.includes(",") ? <p className="mt-1 text-sm text-white/80">{l.name.split(",").slice(1).join(",").trim()}</p> : null}
                  <p className="mt-3 text-sm text-white/90">
                    {l.count} {l.count === 1 ? "property" : "properties"}
                  </p>
                </div>
              </div>
              {l.note ? <p className="mt-4 text-base leading-relaxed text-[var(--ms-muted)]">{l.note}</p> : null}
            </Link>
          ))}
        </div>
      </Section>
    );
  }

  if (look === "exchange") {
    return (
      <Section id="localities" look={look} tone="surface">
        <SectionHead look={look} title="Properties by locality" intro={`${inv.localities.length} localities with live listings.`} />
        <ul className="ms-reveal grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((l) => (
            <li key={l.name}>
              <Link href={href(l.name)} className="group flex items-center justify-between gap-4 border-b border-[var(--ms-line)] py-3.5 text-base text-[var(--ms-ink)] hover:text-[var(--ms-primary-text)]">
                <span className="flex min-w-0 items-center gap-2">
                  <MapPin className="h-4 w-4 shrink-0 text-[var(--ms-muted)]" aria-hidden />
                  <span className="truncate">{l.name}</span>
                </span>
                <span className="shrink-0 rounded-full bg-[var(--ms-soft)] px-2.5 py-0.5 text-sm font-medium">{l.count}</span>
              </Link>
            </li>
          ))}
        </ul>
      </Section>
    );
  }

  return (
    <Section id="localities" look={look} tone="soft">
      <SectionHead
        look={look}
        eyebrow="Areas we know"
        title={`Neighbourhoods we work in every week`}
        intro={dealer.city ? `Local knowledge across ${dealer.city}, with live listings in each area.` : null}
      />
      <div className="ms-reveal grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((l) => (
          <Link
            key={l.name}
            href={href(l.name)}
            className="group flex gap-4 rounded-2xl bg-[var(--ms-surface)] p-4 shadow-sm transition-shadow hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ms-primary)]"
          >
            <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-xl bg-[var(--ms-soft)]">
              <SiteImage src={l.cover} alt="" sizes="96px" fallbackLabel="" />
            </div>
            <div className="min-w-0">
              <p className="font-display text-lg leading-snug text-[var(--ms-ink)]">{l.name.split(",")[0]}</p>
              <p className="text-sm text-[var(--ms-muted)]">
                {l.count} {l.count === 1 ? "listing" : "listings"}
                {l.name.includes(",") ? ` · ${l.name.split(",").slice(1).join(",").trim()}` : ""}
              </p>
              {l.note ? <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-[var(--ms-ink)]">{l.note}</p> : null}
            </div>
          </Link>
        ))}
      </div>
    </Section>
  );
}

/* ───────────────────────── projects ───────────────────────── */

function projectPrice(min: number | null, max: number | null) {
  if (min && max && max > min) return `${inrCompact(min)} – ${inrCompact(max)}`;
  if (min) return `From ${inrCompact(min)}`;
  return null;
}

export function ProjectsBlock({ ctx, look }: { ctx: SiteCtx; look: Look }) {
  const { inv, base } = ctx;
  if (look === "editorial") {
    return (
      <Section id="projects" look={look} tone="surface">
        <SectionHead look={look} eyebrow="Developments" title="Projects we represent" />
        <div className="space-y-20">
          {inv.projects.map((p, i) => (
            <article key={p.id} className={cn("ms-reveal grid items-center gap-8 md:grid-cols-2 md:gap-16", i % 2 === 1 && "md:[&>*:first-child]:order-2")}>
              <div className="relative aspect-[5/4] overflow-hidden bg-[var(--ms-soft)]">
                <SiteImage src={p.cover} alt={p.name} sizes="(max-width:768px) 100vw, 50vw" />
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[var(--ms-accent-text)]">
                  {[titleCase(p.status), p.locality].filter(Boolean).join(" · ")}
                </p>
                <h3 className="mt-3 font-display text-3xl text-[var(--ms-ink)] md:text-4xl">{p.name}</h3>
                {p.description ? <p className="mt-5 max-w-lg text-base leading-relaxed text-[var(--ms-muted)]">{p.description}</p> : null}
                <dl className="mt-8 flex gap-10 border-t border-[var(--ms-line)] pt-5">
                  <div>
                    <dt className="text-xs uppercase tracking-[0.15em] text-[var(--ms-muted)]">Available</dt>
                    <dd className="mt-1 font-display text-2xl text-[var(--ms-ink)]">{p.count}</dd>
                  </div>
                  {projectPrice(p.priceMin, p.priceMax) ? (
                    <div>
                      <dt className="text-xs uppercase tracking-[0.15em] text-[var(--ms-muted)]">Price range</dt>
                      <dd className="mt-1 font-display text-2xl text-[var(--ms-ink)]">{projectPrice(p.priceMin, p.priceMax)}</dd>
                    </div>
                  ) : null}
                </dl>
                <Link href={`${base}/search?q=${encodeURIComponent(p.name)}`} className="mt-8 inline-flex items-center gap-2 border-b border-[var(--ms-ink)] pb-1 text-sm font-semibold text-[var(--ms-ink)]">
                  See homes in {p.name}
                  <ArrowRight className="h-4 w-4" aria-hidden />
                </Link>
              </div>
            </article>
          ))}
        </div>
      </Section>
    );
  }
  return (
    <Section id="projects" look={look} tone={look === "partner" ? "default" : "default"}>
      <SectionHead look={look} eyebrow={look === "partner" ? "Projects" : undefined} title={look === "exchange" ? "Projects" : "Projects we can help you with"} />
      <div className="ms-reveal grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {inv.projects.map((p) => (
          <Link
            key={p.id}
            href={`${base}/search?q=${encodeURIComponent(p.name)}`}
            className={cn(
              "group flex overflow-hidden bg-[var(--ms-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ms-primary)]",
              look === "exchange" ? "rounded-lg border border-[var(--ms-line)]" : "flex-col rounded-2xl shadow-sm",
            )}
          >
            <div className={cn("relative shrink-0 overflow-hidden bg-[var(--ms-soft)]", look === "exchange" ? "w-32" : "aspect-[16/9]")}>
              <SiteImage src={p.cover} alt="" sizes="(max-width:768px) 100vw, 33vw" fallbackLabel="" />
            </div>
            <div className="min-w-0 p-4">
              <p className="text-base font-semibold text-[var(--ms-ink)]">{p.name}</p>
              <p className="mt-0.5 text-sm text-[var(--ms-muted)]">{[titleCase(p.status), p.locality].filter(Boolean).join(" · ")}</p>
              <p className="mt-2 text-sm text-[var(--ms-ink)]">
                {p.count} {p.count === 1 ? "listing" : "listings"}
                {projectPrice(p.priceMin, p.priceMax) ? ` · ${projectPrice(p.priceMin, p.priceMax)}` : ""}
              </p>
            </div>
          </Link>
        ))}
      </div>
    </Section>
  );
}

/* ───────────────────────── people and service ───────────────────────── */

function initials(name: string) {
  return name
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

export function Avatar({ name, photo, className }: { name: string; photo?: string | null; className?: string }) {
  return (
    <span className={cn("relative flex shrink-0 items-center justify-center overflow-hidden bg-[var(--ms-primary)] font-semibold text-[var(--ms-on-primary)]", className)}>
      {photo ? <SiteImage src={photo} alt="" sizes="160px" fallbackLabel="" /> : <span aria-hidden>{initials(name)}</span>}
    </span>
  );
}

export function TeamBlock({ ctx, look }: { ctx: SiteCtx; look: Look }) {
  const team = ctx.config.team.filter((m) => m.name.trim());
  const portraits = look === "editorial" && team.every((m) => m.photo);
  return (
    <Section id="team" look={look} tone={look === "editorial" ? "default" : look === "partner" ? "surface" : "default"}>
      <SectionHead look={look} eyebrow={look === "exchange" ? undefined : "People"} title={look === "partner" ? "The people you'll work with" : "Our team"} />
      <ul className={cn("ms-reveal grid gap-6", portraits ? "sm:grid-cols-2 lg:grid-cols-4" : "sm:grid-cols-2 lg:grid-cols-3")}>
        {team.map((m) => {
          const tel = m.phone && !isFictionalPhone(m.phone) ? telHref(m.phone) : "";
          return (
            <li key={m.name} className={cn(look === "exchange" && "flex items-center gap-4 rounded-lg border border-[var(--ms-line)] bg-[var(--ms-surface)] p-4", (look === "partner" || (look === "editorial" && !portraits)) && "flex items-center gap-4")}>
              {portraits ? (
                <div className="relative mb-4 aspect-[4/5] overflow-hidden bg-[var(--ms-soft)]">
                  {m.photo ? (
                    <SiteImage src={m.photo} alt={m.name} sizes="(max-width:768px) 100vw, 25vw" />
                  ) : (
                    <div className="absolute inset-0 flex items-center justify-center font-display text-5xl text-[var(--ms-muted)]">{initials(m.name)}</div>
                  )}
                </div>
              ) : (
                <Avatar name={m.name} photo={m.photo} className={cn("rounded-full", look === "exchange" ? "h-14 w-14 text-base" : "h-20 w-20 text-xl", look === "editorial" && "font-display")} />
              )}
              <div className="min-w-0">
                <p className={cn("text-[var(--ms-ink)]", look === "editorial" ? "font-display text-xl" : "text-base font-semibold")}>{m.name}</p>
                {m.role ? <p className="text-sm text-[var(--ms-muted)]">{m.role}</p> : null}
                {m.phone ? (
                  tel ? (
                    <a href={tel} className="mt-1 inline-flex items-center gap-1.5 text-sm text-[var(--ms-primary-text)] underline-offset-4 hover:underline">
                      <Phone className="h-3.5 w-3.5" aria-hidden />
                      {displayPhone(m.phone)}
                    </a>
                  ) : (
                    <p className="mt-1 flex items-center gap-1.5 text-sm text-[var(--ms-muted)]">
                      <Phone className="h-3.5 w-3.5" aria-hidden />
                      {displayPhone(m.phone)}
                    </p>
                  )
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

export function ServicesBlock({ ctx, look }: { ctx: SiteCtx; look: Look }) {
  const items = ctx.config.services.filter((s) => s.title.trim());
  if (look === "partner") {
    return (
      <Section id="services" look={look}>
        <SectionHead look={look} eyebrow="How we help" title="Services, start to finish" />
        <ol className={cn("ms-reveal grid gap-px overflow-hidden rounded-2xl bg-[var(--ms-line)] sm:grid-cols-2", items.length % 3 === 0 && "lg:grid-cols-3", items.length === 1 && "sm:grid-cols-1")}>
          {items.map((s, i) => (
            <li key={s.title} className="bg-[var(--ms-surface)] p-7">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--ms-soft)] font-display text-base text-[var(--ms-primary-text)]">{i + 1}</span>
              <h3 className="mt-5 font-display text-xl text-[var(--ms-ink)]">{s.title}</h3>
              {s.body ? <p className="mt-2 text-base leading-relaxed text-[var(--ms-muted)]">{s.body}</p> : null}
            </li>
          ))}
        </ol>
      </Section>
    );
  }
  return (
    <Section id="services" look={look} tone={look === "exchange" ? "surface" : "default"}>
      <SectionHead look={look} eyebrow={look === "editorial" ? "Services" : undefined} title={look === "exchange" ? "Services" : "How we can help"} />
      <ul className={cn("ms-reveal grid gap-x-10 gap-y-8", items.length > 3 ? "sm:grid-cols-2 lg:grid-cols-4" : "sm:grid-cols-3")}>
        {items.map((s) => (
          <li key={s.title} className={cn(look === "editorial" ? "border-t border-[var(--ms-ink)] pt-5" : "border-l-2 border-[var(--ms-primary)] pl-4")}>
            <h3 className={cn("text-[var(--ms-ink)]", look === "editorial" ? "font-display text-xl" : "text-base font-semibold")}>{s.title}</h3>
            {s.body ? <p className="mt-2 text-base leading-relaxed text-[var(--ms-muted)]">{s.body}</p> : null}
          </li>
        ))}
      </ul>
    </Section>
  );
}

export function WhyBlock({ ctx, look }: { ctx: SiteCtx; look: Look }) {
  const { why } = ctx;
  if (look === "editorial") {
    return (
      <Section id="why" look={look} tone="deep">
        <div className="grid gap-12 md:grid-cols-[0.9fr_1.1fr]">
          <SectionHead look={look} eyebrow="Our approach" title={why.heading} intro={why.intro} dark />
          <ol className="ms-reveal space-y-8">
            {why.items.map((item, i) => (
              <li key={item.title + i} className="grid grid-cols-[2.5rem_1fr] gap-4 border-t border-white/15 pt-6">
                <span className="font-display text-lg text-white/60">{String(i + 1).padStart(2, "0")}</span>
                <div>
                  <h3 className="font-display text-xl text-white md:text-2xl">{item.title}</h3>
                  {item.body ? <p className="mt-2 text-base leading-relaxed text-white/75">{item.body}</p> : null}
                </div>
              </li>
            ))}
          </ol>
        </div>
      </Section>
    );
  }
  return (
    <Section id="why" look={look} tone={look === "partner" ? "soft" : "default"}>
      <SectionHead look={look} eyebrow={look === "partner" ? "Why us" : undefined} title={why.heading} intro={why.intro} />
      <ul className={cn("ms-reveal grid gap-4", why.items.length > 3 ? "sm:grid-cols-2 lg:grid-cols-4" : "sm:grid-cols-3")}>
        {why.items.map((item, i) => (
          <li
            key={item.title + i}
            className={cn("p-6", look === "partner" ? "rounded-2xl bg-[var(--ms-surface)]" : "rounded-lg border border-[var(--ms-line)] bg-[var(--ms-surface)]")}
          >
            <span className="mb-4 block h-1 w-8 rounded-full bg-[var(--ms-accent)]" aria-hidden />
            <h3 className={cn("text-[var(--ms-ink)]", look === "partner" ? "font-display text-lg" : "text-base font-semibold")}>{item.title}</h3>
            {item.body ? <p className="mt-2 text-base leading-relaxed text-[var(--ms-muted)]">{item.body}</p> : null}
          </li>
        ))}
      </ul>
    </Section>
  );
}

export function TestimonialsBlock({ ctx, look }: { ctx: SiteCtx; look: Look }) {
  const items = (ctx.dealer.testimonials || []).filter((t) => t.name && t.text);
  if (look === "editorial") {
    const [first, ...rest] = items;
    return (
      <Section id="testimonials" look={look}>
        <figure className="ms-reveal mx-auto max-w-4xl text-center">
          <blockquote className="font-display text-2xl leading-snug text-[var(--ms-ink)] md:text-4xl">&ldquo;{first.text}&rdquo;</blockquote>
          <figcaption className="mt-6 text-sm uppercase tracking-[0.2em] text-[var(--ms-muted)]">
            {first.name}
            {first.city ? ` · ${first.city}` : ""}
          </figcaption>
        </figure>
        {rest.length ? (
          <div className="mt-16 grid gap-10 border-t border-[var(--ms-line)] pt-12 md:grid-cols-2">
            {rest.slice(0, 4).map((t) => (
              <figure key={t.name + t.text}>
                <blockquote className="text-lg leading-relaxed text-[var(--ms-ink)]">&ldquo;{t.text}&rdquo;</blockquote>
                <figcaption className="mt-3 text-sm text-[var(--ms-muted)]">
                  {t.name}
                  {t.city ? ` · ${t.city}` : ""}
                </figcaption>
              </figure>
            ))}
          </div>
        ) : null}
      </Section>
    );
  }
  return (
    <Section id="testimonials" look={look} tone={look === "partner" ? "surface" : "default"}>
      <SectionHead look={look} eyebrow={look === "partner" ? "Kind words" : undefined} title={look === "partner" ? "What our clients say" : "Client reviews"} />
      <div className="ms-reveal grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {items.map((t) => (
          <figure
            key={t.name + t.text}
            className={cn("flex flex-col p-6", look === "partner" ? "rounded-2xl bg-[var(--ms-soft)]" : "rounded-lg border border-[var(--ms-line)] bg-[var(--ms-surface)]")}
          >
            <blockquote className="flex-1 text-base leading-relaxed text-[var(--ms-ink)]">&ldquo;{t.text}&rdquo;</blockquote>
            <figcaption className="mt-5 flex items-center gap-3">
              <Avatar name={t.name} className="h-10 w-10 rounded-full text-sm" />
              <span>
                <span className="block text-sm font-semibold text-[var(--ms-ink)]">{t.name}</span>
                {t.city ? <span className="block text-sm text-[var(--ms-muted)]">{t.city}</span> : null}
              </span>
            </figcaption>
          </figure>
        ))}
      </div>
    </Section>
  );
}

export function InsightsBlock({ ctx, look }: { ctx: SiteCtx; look: Look }) {
  const items = ctx.config.insights.filter((s) => s.title.trim() && s.body.trim());
  return (
    <Section id="insights" look={look} tone={look === "editorial" ? "surface" : "default"}>
      <SectionHead look={look} eyebrow={look === "exchange" ? undefined : "Notes from the field"} title={look === "exchange" ? "Guides" : "Guides and local notes"} />
      <div className={cn("ms-reveal grid gap-8", items.length > 1 ? "md:grid-cols-2 lg:grid-cols-3" : "max-w-3xl")}>
        {items.slice(0, 6).map((s, i) => (
          <article
            key={s.title + i}
            className={cn(look === "editorial" ? "border-t border-[var(--ms-ink)] pt-6" : look === "partner" ? "rounded-2xl bg-[var(--ms-surface)] p-6 shadow-sm" : "rounded-lg border border-[var(--ms-line)] bg-[var(--ms-surface)] p-5")}
          >
            <h3 className={cn("text-[var(--ms-ink)]", look === "exchange" ? "text-base font-semibold" : "font-display text-xl leading-snug")}>{s.title}</h3>
            <p className="mt-3 whitespace-pre-line text-base leading-relaxed text-[var(--ms-muted)]">{s.body}</p>
          </article>
        ))}
      </div>
    </Section>
  );
}

export function FaqBlock({ ctx, look }: { ctx: SiteCtx; look: Look }) {
  const items = ctx.config.faqs.filter((f) => f.q.trim() && f.a.trim());
  return (
    <Section id="faq" look={look} tone={look === "partner" ? "soft" : "default"}>
      <div className={cn("grid gap-10", look !== "exchange" && "md:grid-cols-[0.8fr_1.2fr]")}>
        <SectionHead look={look} eyebrow={look === "exchange" ? undefined : "Questions"} title="Frequently asked questions" />
        <div className="ms-reveal divide-y divide-[var(--ms-line)] border-y border-[var(--ms-line)]">
          {items.map((f, i) => (
            <details key={f.q + i} className="group py-1">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-4 text-left text-lg font-medium text-[var(--ms-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ms-primary)] [&::-webkit-details-marker]:hidden">
                {f.q}
                <Plus className="h-5 w-5 shrink-0 text-[var(--ms-muted)] transition-transform duration-200 group-open:rotate-45" aria-hidden />
              </summary>
              <p className="pb-5 pr-10 text-base leading-relaxed text-[var(--ms-muted)]">{f.a}</p>
            </details>
          ))}
        </div>
      </div>
    </Section>
  );
}

/* ───────────────────────── contact and map ───────────────────────── */

export function ContactBlock({ ctx, look }: { ctx: SiteCtx; look: Look }) {
  const { dealer, config } = ctx;
  const waHref = !isFictionalPhone(ctx.whatsapp) ? whatsappLink(ctx.whatsapp, `Hi ${dealer.business_name}, I'd like to enquire about your properties.`) : "";
  const telLink = !isFictionalPhone(ctx.phone) ? telHref(ctx.phone) : "";
  const dark = look === "editorial";
  const rows = [
    ctx.phone && { icon: Phone, label: "Call", value: displayPhone(ctx.phone), href: telLink },
    ctx.whatsapp && waHref && { icon: MessageCircle, label: "WhatsApp", value: displayPhone(ctx.whatsapp), href: waHref },
    ctx.email && { icon: Mail, label: "Email", value: ctx.email, href: `mailto:${ctx.email}` },
    dealer.business_address && { icon: MapPin, label: "Office", value: dealer.business_address, href: "" },
    config.office_hours && { icon: Clock, label: "Hours", value: config.office_hours, href: "" },
  ].filter(Boolean) as { icon: typeof Phone; label: string; value: string; href: string }[];

  return (
    <Section id="contact" look={look} tone={dark ? "deep" : look === "partner" ? "surface" : "default"}>
      <div className="grid gap-12 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
        <div>
          <SectionHead
            look={look}
            eyebrow={look === "exchange" ? undefined : "Contact"}
            title={look === "partner" ? `Talk to ${dealer.owner_name.split(" ")[0]}` : look === "editorial" ? "Arrange a private viewing" : "Tell us what you're looking for"}
            intro={`${dealer.business_name} usually replies the same day.`}
            dark={dark}
          />
          <ul className="space-y-5">
            {rows.map((r) => (
              <li key={r.label} className="flex items-start gap-4">
                <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-full", dark ? "bg-white/10 text-white" : "bg-[var(--ms-soft)] text-[var(--ms-primary-text)]")}>
                  <r.icon className="h-4 w-4" aria-hidden />
                </span>
                <span className="min-w-0">
                  <span className={cn("block text-xs font-semibold uppercase tracking-wide", dark ? "text-white/60" : "text-[var(--ms-muted)]")}>{r.label}</span>
                  {r.href ? (
                    <a
                      href={r.href}
                      target={r.href.startsWith("http") ? "_blank" : undefined}
                      rel={r.href.startsWith("http") ? "noopener noreferrer" : undefined}
                      className={cn("block break-words text-base underline-offset-4 hover:underline", dark ? "text-white" : "text-[var(--ms-ink)]")}
                    >
                      {r.value}
                    </a>
                  ) : (
                    <span className={cn("block break-words text-base", dark ? "text-white" : "text-[var(--ms-ink)]")}>{r.value}</span>
                  )}
                </span>
              </li>
            ))}
          </ul>
          <ContactActions
            accountId={dealer.account_id}
            slug={dealer.slug}
            phone={ctx.phone}
            whatsapp={ctx.whatsapp}
            businessName={dealer.business_name}
            look={look}
            tone={dark ? "dark" : "light"}
            show={["visit", "callback"]}
            className="mt-8"
          />
        </div>
        <div className={cn("bg-white p-6 text-[var(--ms-ink)] md:p-8", look === "partner" ? "rounded-2xl shadow-sm ring-1 ring-[var(--ms-line)]" : look === "exchange" ? "rounded-lg border border-[var(--ms-line)]" : "")}>
          <h3 className="font-display text-xl text-[var(--ms-ink)]">Send an enquiry</h3>
          <p className="mb-5 mt-1 text-sm text-[var(--ms-muted)]">Share what you need and a good time to call.</p>
          <EnquiryForm accountId={dealer.account_id} slug={dealer.slug} source="website" submitLabel="Send enquiry" />
        </div>
      </div>
    </Section>
  );
}

export function MapBlock({ ctx, look }: { ctx: SiteCtx; look: Look }) {
  const { dealer, config } = ctx;
  const address = dealer.business_address || "";
  const mapsHref = dealer.maps_url || (address ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}` : "");
  const embed = address ? `https://maps.google.com/maps?q=${encodeURIComponent(address)}&z=15&output=embed` : "";
  return (
    <Section id="maps" look={look} tone={look === "editorial" ? "default" : "soft"} className={look === "editorial" ? "pt-0 md:pt-0" : ""}>
      <div className={cn("grid overflow-hidden md:grid-cols-[0.8fr_1.2fr]", look === "partner" ? "rounded-2xl bg-[var(--ms-surface)]" : look === "exchange" ? "rounded-lg border border-[var(--ms-line)] bg-[var(--ms-surface)]" : "border border-[var(--ms-line)] bg-[var(--ms-surface)]")}>
        <div className="p-6 md:p-10">
          <p className="text-xs font-semibold uppercase tracking-[0.15em] text-[var(--ms-accent-text)]">Visit the office</p>
          <h2 className={cn("mt-3 font-display text-[var(--ms-ink)]", look === "exchange" ? "text-2xl" : "text-3xl")}>{dealer.business_name}</h2>
          {address ? <p className="mt-4 text-base leading-relaxed text-[var(--ms-ink)]">{address}</p> : null}
          {config.office_hours ? (
            <p className="mt-3 flex items-center gap-2 text-base text-[var(--ms-muted)]">
              <Clock className="h-4 w-4" aria-hidden />
              {config.office_hours}
            </p>
          ) : null}
          {mapsHref ? (
            <a
              href={mapsHref}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-6 inline-flex h-11 items-center gap-2 rounded-md border border-[var(--ms-ink)] px-5 text-sm font-semibold text-[var(--ms-ink)] hover:bg-[var(--ms-ink)] hover:text-[var(--ms-bg)]"
            >
              <MapPin className="h-4 w-4" aria-hidden />
              Get directions
            </a>
          ) : null}
        </div>
        <div className="relative min-h-[260px] bg-[var(--ms-soft)]">
          {embed ? (
            <iframe
              title={`Map showing ${dealer.business_name}`}
              src={embed}
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              className="absolute inset-0 h-full w-full border-0"
            />
          ) : null}
        </div>
      </div>
    </Section>
  );
}

/* ───────────────────────── footer ───────────────────────── */

const SOCIAL_LABEL: Record<string, string> = { instagram: "Instagram", facebook: "Facebook", youtube: "YouTube", linkedin: "LinkedIn", x: "X" };

export function SiteFooter({ ctx, look }: { ctx: SiteCtx; look: Look }) {
  const { dealer, config, inv, base } = ctx;
  const socials = Object.entries(config.social).filter(([, v]) => v && /^https?:\/\//i.test(v));
  const dark = look !== "exchange";
  const browse = [
    ...inv.purposeTiles.map((t) => ({ href: `${base}/search?${t.href}`, label: t.label })),
    ...(inv.total ? [{ href: `${base}/search`, label: "All properties" }] : []),
  ];
  return (
    <footer className={cn(dark ? "bg-[var(--ms-deep)] text-[var(--ms-on-deep)]" : "border-t border-[var(--ms-line)] bg-[var(--ms-surface)] text-[var(--ms-ink)]")}>
      <Wrap look={look} className="py-14">
        <div className="grid gap-10 md:grid-cols-[1.4fr_1fr_1fr]">
          <div>
            <p className="font-display text-2xl">{dealer.business_name}</p>
            {dealer.city ? <p className={cn("mt-1 text-sm", dark ? "text-white/65" : "text-[var(--ms-muted)]")}>Real estate in {dealer.city}</p> : null}
            {socials.length ? (
              <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-2">
                {socials.map(([k, v]) => (
                  <li key={k}>
                    <a href={v} target="_blank" rel="noopener noreferrer" className="text-sm underline-offset-4 hover:underline">
                      {SOCIAL_LABEL[k]}
                    </a>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
          {browse.length ? (
            <div>
              <p className={cn("text-xs font-semibold uppercase tracking-[0.15em]", dark ? "text-white/60" : "text-[var(--ms-muted)]")}>Browse</p>
              <ul className="mt-4 space-y-2.5">
                {browse.map((b) => (
                  <li key={b.href}>
                    <Link href={b.href} className="text-sm underline-offset-4 hover:underline">
                      {b.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <div />
          )}
          <div>
            <p className={cn("text-xs font-semibold uppercase tracking-[0.15em]", dark ? "text-white/60" : "text-[var(--ms-muted)]")}>Contact</p>
            <ul className="mt-4 space-y-2.5 text-sm">
              {ctx.phone ? <li>{displayPhone(ctx.phone)}</li> : null}
              {ctx.email ? (
                <li>
                  <a href={`mailto:${ctx.email}`} className="underline-offset-4 hover:underline">
                    {ctx.email}
                  </a>
                </li>
              ) : null}
              {dealer.business_address ? <li className={dark ? "text-white/80" : "text-[var(--ms-muted)]"}>{dealer.business_address}</li> : null}
            </ul>
          </div>
        </div>
        <div className={cn("mt-12 flex flex-wrap items-center justify-between gap-4 border-t pt-6 text-xs", dark ? "border-white/15 text-white/65" : "border-[var(--ms-line)] text-[var(--ms-muted)]")}>
          <p>
            © {new Date().getFullYear()} {dealer.business_name}
            {config.rera ? ` · RERA ${config.rera}` : ""}
          </p>
          {config.privacy_url ? (
            <a href={config.privacy_url} target="_blank" rel="noopener noreferrer" className="underline-offset-4 hover:underline">
              Privacy policy
            </a>
          ) : null}
        </div>
      </Wrap>
    </footer>
  );
}
