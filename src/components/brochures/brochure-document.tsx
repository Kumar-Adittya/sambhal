import Image from "next/image";
import type { ReactNode } from "react";
import { Globe, Mail, MapPin, MessageCircle, Phone } from "lucide-react";
import { cn } from "@/lib/utils";
import { fmtPhone, type BrochureView, type Row, type Section } from "./brochure-model";

/**
 * The brochure a buyer or tenant reads. One component, two personalities:
 * - Residential: editorial. Big cover photo, generous space, a calm column of facts.
 * - Commercial: structured. An "at a glance" panel next to the photo, then numbered sections.
 * Both read in the same order: property and place, price, key specs, highlights, photos, terms, contact.
 * Type is Geist throughout (no serif), body text is at least 14px, and colour comes from tokens;
 * `accent` is the dealer's brand colour, used only for small accents.
 */
export function BrochureDocument({
  view,
  accent,
  waHref,
  telHref,
  className,
  compact,
}: {
  view: BrochureView;
  accent?: string | null;
  /** WhatsApp link for the call to action, when the number can receive messages. */
  waHref?: string;
  telHref?: string;
  className?: string;
  /** Force the narrow (phone) layout, used by the builder's mobile preview. */
  compact?: boolean;
}) {
  const residential = view.kind === "residential";
  return (
    <article
      aria-label={`Brochure: ${view.title}`}
      className={cn(
        "brochure-doc overflow-hidden bg-card font-sans text-foreground antialiased",
        className,
      )}
      style={accent ? ({ "--brochure-accent": accent } as React.CSSProperties) : undefined}
      data-compact={compact ? "true" : undefined}
    >
      <Masthead view={view} />
      {residential ? <ResidentialBody view={view} compact={compact} /> : <CommercialBody view={view} compact={compact} />}
      <Contact view={view} waHref={waHref} telHref={telHref} compact={compact} />
      <Footer view={view} />
    </article>
  );
}

/* ───────────────────────── shared pieces ───────────────────────── */

const ACCENT = "text-[color:var(--brochure-accent,var(--primary))]";
const ACCENT_BG = "bg-[color:var(--brochure-accent,var(--primary))]";

function Masthead({ view }: { view: BrochureView }) {
  return (
    <header className="flex items-center justify-between gap-4 border-b border-border px-5 py-4 sm:px-8 print:px-0">
      <div className="flex min-w-0 items-center gap-3">
        {view.contact.logo ? (
          <Image
            src={view.contact.logo}
            alt=""
            width={36}
            height={36}
            className="h-9 w-9 shrink-0 rounded-md object-contain"
            unoptimized
          />
        ) : (
          <span
            className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-md text-sm font-semibold text-primary-foreground", ACCENT_BG)}
            aria-hidden
          >
            {view.contact.business.slice(0, 1).toUpperCase()}
          </span>
        )}
        <div className="min-w-0">
          <p className="truncate text-base font-semibold tracking-tight">{view.contact.business}</p>
          <p className="text-sm text-muted-foreground">Property brochure</p>
        </div>
      </div>
      <div className="shrink-0 text-right">
        <p className="text-xs uppercase tracking-wider text-muted-foreground">Ref.</p>
        <p className="text-sm font-medium tabular-nums">{view.ref}</p>
      </div>
    </header>
  );
}

function Eyebrow({ items }: { items: string[] }) {
  return (
    <p className={cn("flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-medium", ACCENT)}>
      {items.map((t, i) => (
        <span key={t} className="flex items-center gap-2">
          {i > 0 ? <span className="h-1 w-1 rounded-full bg-border" aria-hidden /> : null}
          {t}
        </span>
      ))}
    </p>
  );
}

function Address({ view }: { view: BrochureView }) {
  if (!view.addressLine && !view.landmark) return null;
  return (
    <div className="space-y-1 text-[15px] leading-6 text-muted-foreground">
      {view.addressLine ? (
        <p className="flex items-start gap-1.5">
          <MapPin className="mt-1 h-4 w-4 shrink-0" aria-hidden />
          <span>
            {view.addressLine}
            {view.mapUrl ? (
              <>
                {" · "}
                <a href={view.mapUrl} target="_blank" rel="noopener noreferrer" className={cn("font-medium underline-offset-2 hover:underline", ACCENT)}>
                  Open map
                </a>
              </>
            ) : null}
          </span>
        </p>
      ) : null}
      {view.landmark ? <p className="pl-[22px]">{view.landmark}</p> : null}
    </div>
  );
}

function Price({ view, size = "lg" }: { view: BrochureView; size?: "lg" | "md" }) {
  const p = view.price;
  return (
    <div>
      <p className="text-sm text-muted-foreground">{view.purpose === "rent" ? "Rent" : p.basis || "Price"}</p>
      <p className={cn("font-semibold tracking-tight tabular-nums", size === "lg" ? "text-3xl sm:text-4xl" : "text-2xl")}>
        {p.main}
        {view.purpose === "rent" && p.basis ? <span className="ml-1.5 text-base font-normal text-muted-foreground">{p.basis}</span> : null}
      </p>
      {p.exact || p.negotiable ? (
        <p className="mt-0.5 text-sm text-muted-foreground">
          {[p.exact, p.negotiable ? "Negotiable" : ""].filter(Boolean).join(" · ")}
        </p>
      ) : null}
    </div>
  );
}

function Photo({ src, alt, className, sizes, priority }: { src: string; alt: string; className?: string; sizes: string; priority?: boolean }) {
  return (
    <div className={cn("relative overflow-hidden bg-muted", className)}>
      <Image src={src} alt={alt} fill className="object-cover" sizes={sizes} priority={priority} />
    </div>
  );
}

function Gallery({ view, skipFirst, compact }: { view: BrochureView; skipFirst: boolean; compact?: boolean }) {
  const photos = view.photos.slice(skipFirst ? 1 : 0, skipFirst ? 7 : 6);
  if (!photos.length) return null;
  return (
    <SectionBlock title="Photos" flow>
      <div className={cn("grid gap-4", !compact && "sm:grid-cols-2")}>
        {photos.map((p, i) => (
          <figure
            key={p.url + i}
            className={cn("break-inside-avoid", !compact && photos.length % 2 === 1 && i === 0 && "sm:col-span-2")}
          >
            <Photo
              src={p.url}
              alt={p.caption || `${view.title}, photo ${i + 1}`}
              className={cn("rounded-lg", !compact && photos.length % 2 === 1 && i === 0 ? "aspect-[16/9]" : "aspect-[4/3]")}
              sizes="(max-width: 640px) 100vw, 400px"
            />
            {p.caption ? <figcaption className="mt-2 text-sm text-muted-foreground">{p.caption}</figcaption> : null}
          </figure>
        ))}
      </div>
    </SectionBlock>
  );
}

function SectionBlock({
  title,
  number,
  children,
  className,
  flow,
}: {
  title: string;
  number?: string;
  children: ReactNode;
  className?: string;
  /** Long sections (photos) may break across printed pages; their items stay whole. */
  flow?: boolean;
}) {
  return (
    <section className={cn("space-y-4", !flow && "break-inside-avoid", className)} data-flow={flow ? "" : undefined}>
      <h2 className="flex items-baseline gap-3 text-lg font-semibold tracking-tight">
        {number ? <span className={cn("text-sm font-medium tabular-nums", ACCENT)}>{number}</span> : null}
        {title}
      </h2>
      {children}
    </section>
  );
}

function Specs({ rows, compact }: { rows: Row[]; compact?: boolean }) {
  return (
    <dl className={cn("grid gap-x-8 border-t border-border", !compact && "sm:grid-cols-2")}>
      {rows.map((r) => (
        <div key={r.key + r.label} className="flex items-baseline justify-between gap-4 border-b border-border py-2.5">
          <dt className="text-sm text-muted-foreground">{r.label}</dt>
          <dd className="text-right text-[15px] font-medium">{r.value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Highlights({ items, compact }: { items: string[]; compact?: boolean }) {
  if (!items.length) return null;
  return (
    <SectionBlock title="Highlights">
      <ul className={cn("grid gap-3", !compact && "sm:grid-cols-2")}>
        {items.map((h) => (
          <li key={h} className="flex gap-3 text-[15px] leading-6">
            <span className={cn("mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full", ACCENT_BG)} aria-hidden />
            {h}
          </li>
        ))}
      </ul>
    </SectionBlock>
  );
}

function Chips({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <SectionBlock title={title}>
      <ul className="flex flex-wrap gap-2">
        {items.map((a) => (
          <li key={a} className="rounded-md border border-border px-3 py-1.5 text-sm">
            {a}
          </li>
        ))}
      </ul>
    </SectionBlock>
  );
}

function Overview({ text }: { text: string }) {
  if (!text) return null;
  return (
    <SectionBlock title="About this property">
      <p className="max-w-prose whitespace-pre-line text-[15px] leading-7 text-foreground">{text}</p>
    </SectionBlock>
  );
}

/* ───────────────────────── residential ───────────────────────── */

function ResidentialBody({ view, compact }: { view: BrochureView; compact?: boolean }) {
  const cover = view.photos[0];
  return (
    <>
      {cover ? (
        <Photo
          src={cover.url}
          alt={cover.caption || view.title}
          className={cn("aspect-[4/3]", !compact && "sm:aspect-[16/9]")}
          sizes="(max-width: 900px) 100vw, 900px"
          priority
        />
      ) : null}
      <div className="space-y-10 px-5 py-8 sm:px-8 print:px-0">
        <div className="space-y-5">
          <div className="space-y-3">
            <Eyebrow items={view.eyebrow} />
            <h1 className="text-balance text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">{view.title}</h1>
            {view.tagline ? <p className="max-w-prose text-lg leading-7 text-muted-foreground">{view.tagline}</p> : null}
            <Address view={view} />
          </div>
          <Price view={view} />
        </div>

        {view.keyFacts.length ? (
          <dl className="flex flex-wrap gap-px overflow-hidden rounded-lg border border-border bg-border">
            {view.keyFacts.map((f) => (
              <div key={f.key} className={cn("flex-1 bg-card px-4 py-3", compact ? "min-w-[45%]" : "min-w-[140px]")}>
                <dt className="text-sm text-muted-foreground">{f.label}</dt>
                <dd className="mt-0.5 text-base font-semibold leading-snug">{f.value}</dd>
              </div>
            ))}
          </dl>
        ) : null}

        <Highlights items={view.highlights} compact={compact} />
        <Overview text={view.overview} />
        <Gallery view={view} skipFirst compact={compact} />
        {view.sections.map((sec) => (
          <SectionBlock key={sec.key} title={sec.title}>
            <Specs rows={sec.rows} compact={compact} />
          </SectionBlock>
        ))}
        <Chips title={view.amenitiesTitle} items={view.amenities} />
      </div>
    </>
  );
}

/* ───────────────────────── commercial ───────────────────────── */

function CommercialBody({ view, compact }: { view: BrochureView; compact?: boolean }) {
  const cover = view.photos[0];
  const nums = (i: number) => String(i + 1).padStart(2, "0");
  const sections: Section[] = view.sections;
  let n = 0;
  return (
    <div className="space-y-10 px-5 py-8 sm:px-8 print:px-0">
      <div className="space-y-3">
        <Eyebrow items={view.eyebrow} />
        <h1 className="text-balance text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">{view.title}</h1>
        {view.tagline ? <p className="max-w-prose text-lg leading-7 text-muted-foreground">{view.tagline}</p> : null}
        <Address view={view} />
      </div>

      <div className={cn("grid gap-5", !compact && "md:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]")}>
        {cover ? (
          <Photo
            src={cover.url}
            alt={cover.caption || view.title}
            className="aspect-[4/3] rounded-lg"
            sizes="(max-width: 900px) 100vw, 520px"
            priority
          />
        ) : null}
        <div className="flex flex-col justify-between gap-5 rounded-lg border border-border p-5 break-inside-avoid">
          <Price view={view} size="md" />
          {view.keyFacts.length ? (
            <dl className="divide-y divide-border border-t border-border">
              {view.keyFacts.map((f) => (
                <div key={f.key} className="flex items-baseline justify-between gap-4 py-2.5">
                  <dt className="text-sm text-muted-foreground">{f.label}</dt>
                  <dd className="text-right text-[15px] font-semibold">{f.value}</dd>
                </div>
              ))}
            </dl>
          ) : null}
        </div>
      </div>

      {view.suitableUses.length ? (
        <SectionBlock title="Suitable for" number={nums(n++)}>
          <ul className="flex flex-wrap gap-2">
            {view.suitableUses.map((u) => (
              <li key={u} className="rounded-md bg-muted px-3 py-1.5 text-sm font-medium">
                {u}
              </li>
            ))}
          </ul>
        </SectionBlock>
      ) : null}

      {view.highlights.length || view.overview ? (
        <SectionBlock title="Overview" number={nums(n++)}>
          {view.overview ? <p className="max-w-prose whitespace-pre-line text-[15px] leading-7">{view.overview}</p> : null}
          {view.highlights.length ? (
            <ul className={cn("grid gap-3", !compact && "sm:grid-cols-2")}>
              {view.highlights.map((h) => (
                <li key={h} className="flex gap-3 rounded-lg bg-muted px-4 py-3 text-[15px] leading-6">
                  <span className={cn("mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full", ACCENT_BG)} aria-hidden />
                  {h}
                </li>
              ))}
            </ul>
          ) : null}
        </SectionBlock>
      ) : null}

      {sections.map((sec) => (
        <SectionBlock key={sec.key} title={sec.title} number={nums(n++)}>
          <Specs rows={sec.rows} compact={compact} />
        </SectionBlock>
      ))}

      {view.amenities.length ? (
        <SectionBlock title={view.amenitiesTitle} number={nums(n++)}>
          <ul className="flex flex-wrap gap-2">
            {view.amenities.map((a) => (
              <li key={a} className="rounded-md border border-border px-3 py-1.5 text-sm">
                {a}
              </li>
            ))}
          </ul>
        </SectionBlock>
      ) : null}

      <Gallery view={view} skipFirst compact={compact} />
    </div>
  );
}

/* ───────────────────────── contact + footer ───────────────────────── */

function Contact({ view, waHref, telHref, compact }: { view: BrochureView; waHref?: string; telHref?: string; compact?: boolean }) {
  const c = view.contact;
  const line = (icon: ReactNode, text: string, href?: string) => (
    <li className="flex items-start gap-2.5 text-[15px] leading-6">
      <span className="mt-1 text-muted-foreground">{icon}</span>
      {href ? (
        <a href={href} className="break-words underline-offset-2 hover:underline">
          {text}
        </a>
      ) : (
        <span className="break-words">{text}</span>
      )}
    </li>
  );
  return (
    <section className="mx-5 mb-8 break-inside-avoid rounded-xl bg-muted p-5 sm:mx-8 sm:p-6 print:mx-0">
      <div className={cn("grid gap-6", !compact && "md:grid-cols-[minmax(0,1fr)_auto] md:items-end")}>
        <div className="space-y-4">
          <div>
            <p className="text-sm text-muted-foreground">{c.cta}</p>
            <p className="text-xl font-semibold tracking-tight">{c.name || c.business}</p>
            {c.name ? <p className="text-[15px] text-muted-foreground">{c.business}</p> : null}
          </div>
          <ul className="space-y-1.5">
            {c.phone ? line(<Phone className="h-4 w-4" aria-hidden />, fmtPhone(c.phone), telHref) : null}
            {c.whatsapp && c.whatsapp.replace(/\D/g, "").slice(-10) !== c.phone.replace(/\D/g, "").slice(-10)
              ? line(<MessageCircle className="h-4 w-4" aria-hidden />, `WhatsApp ${fmtPhone(c.whatsapp)}`)
              : null}
            {c.email ? line(<Mail className="h-4 w-4" aria-hidden />, c.email, `mailto:${c.email}`) : null}
            {c.website ? line(<Globe className="h-4 w-4" aria-hidden />, c.website.replace(/^https?:\/\//, ""), c.website) : null}
            {c.office ? line(<MapPin className="h-4 w-4" aria-hidden />, c.office) : null}
          </ul>
        </div>
        {waHref || telHref ? (
          <div className="flex flex-wrap gap-2 print:hidden">
            {waHref ? (
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                className={cn("inline-flex h-11 items-center gap-2 rounded-md px-5 text-[15px] font-medium text-primary-foreground", ACCENT_BG)}
              >
                <MessageCircle className="h-4 w-4" aria-hidden /> {c.cta}
              </a>
            ) : null}
            {telHref ? (
              <a href={telHref} className="inline-flex h-11 items-center gap-2 rounded-md border border-border bg-card px-5 text-[15px] font-medium">
                <Phone className="h-4 w-4" aria-hidden /> Call
              </a>
            ) : null}
          </div>
        ) : null}
      </div>
    </section>
  );
}

function Footer({ view }: { view: BrochureView }) {
  return (
    <footer className="space-y-2 border-t border-border px-5 py-5 text-[13px] leading-5 text-muted-foreground sm:px-8 print:px-0">
      {view.terms.map((t) => (
        <p key={t}>{t}</p>
      ))}
      <p>
        {view.ref}
        {view.dated ? ` · Shared ${view.dated}` : ""} · Made with Sambhaal
      </p>
    </footer>
  );
}
