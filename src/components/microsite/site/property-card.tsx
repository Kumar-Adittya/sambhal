import Link from "next/link";
import { ArrowUpRight, Bath, BedDouble, Layers, MapPin, Ruler, Sofa } from "lucide-react";
import type { Listing } from "@/lib/types";
import { cn } from "@/lib/utils";
import {
  CARD_SHAPES,
  areaLabel,
  availabilityLabel,
  cardFacts,
  coverOf,
  floorLabel,
  kindOf,
  num,
  priceLabel,
  purposeLabel,
  shortLocality,
  titleCase,
  type CardShape,
} from "../site-model";
import { SiteImage } from "./site-image";

export type CardLook = "editorial" | "exchange" | "partner";

function imageKind(l: Listing) {
  if (/plot|land/i.test(l.property_type || "")) return "plot" as const;
  return kindOf(l);
}

export function PropertyCard({
  listing,
  base,
  look,
  shape = "landscape",
  priority = false,
  className,
}: {
  listing: Listing;
  base: string;
  look: CardLook;
  shape?: CardShape;
  priority?: boolean;
  className?: string;
}) {
  const href = `${base}/property/${listing.id}`;
  const ratio = CARD_SHAPES.find((s) => s.id === shape)?.ratio || "aspect-[4/3]";
  const facts = cardFacts(listing);
  const status = listing.availability === "under_construction" ? availabilityLabel(listing.availability) : null;
  const image = (
    <SiteImage
      src={coverOf(listing)}
      alt={listing.title}
      kind={imageKind(listing)}
      priority={priority}
      className="transition-transform duration-700 ease-out group-hover:scale-[1.03]"
    />
  );

  if (look === "editorial") {
    return (
      <Link href={href} className={cn("ms-card group block focus-visible:outline-none", className)}>
        <div className={cn("relative overflow-hidden bg-[var(--ms-soft)]", ratio)}>
          {image}
          {status ? (
            <span className="absolute left-4 top-4 bg-[var(--ms-surface)] px-2.5 py-1 text-xs font-medium text-[var(--ms-ink)]">
              {status}
            </span>
          ) : null}
        </div>
        <div className="pt-5">
          <p className="text-xs font-medium uppercase tracking-[0.18em] text-[var(--ms-accent-text)]">
            {purposeLabel(listing)} · {titleCase(listing.property_type)}
          </p>
          <h3 className="mt-2 font-display text-xl leading-snug text-[var(--ms-ink)] underline-offset-4 group-hover:underline group-focus-visible:underline md:text-[1.375rem]">
            {listing.title}
          </h3>
          <p className="mt-1.5 text-sm text-[var(--ms-muted)]">{listing.locality}</p>
          <div className="mt-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2 border-t border-[var(--ms-line)] pt-3">
            {facts.length ? (
              <p className="text-sm text-[var(--ms-ink)]">{facts.join("  ·  ")}</p>
            ) : (
              <span />
            )}
            <p className="text-base font-semibold text-[var(--ms-ink)]">{priceLabel(listing)}</p>
          </div>
        </div>
      </Link>
    );
  }

  if (look === "exchange") {
    const icons = exchangeFacts(listing);
    return (
      <Link
        href={href}
        className={cn(
          "ms-card group flex flex-col overflow-hidden rounded-lg border border-[var(--ms-line)] bg-[var(--ms-surface)] transition-shadow hover:shadow-[0_10px_30px_-16px_rgba(15,23,32,0.35)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ms-primary)] focus-visible:ring-offset-2",
          className,
        )}
      >
        <div className={cn("relative overflow-hidden bg-[var(--ms-soft)]", ratio)}>
          {image}
          <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
            <span className="rounded-md bg-[var(--ms-primary)] px-2 py-1 text-xs font-semibold text-[var(--ms-on-primary)]">
              {purposeLabel(listing)}
            </span>
            {listing.featured ? (
              <span className="rounded-md bg-[var(--ms-surface)] px-2 py-1 text-xs font-semibold text-[var(--ms-ink)]">
                Featured
              </span>
            ) : null}
          </div>
        </div>
        <div className="flex flex-1 flex-col p-4">
          <p className="text-lg font-semibold tracking-tight text-[var(--ms-ink)]">
            {priceLabel(listing)}
            {listing.negotiable && Number(listing.price) > 0 ? (
              <span className="ml-2 text-xs font-normal text-[var(--ms-muted)]">Negotiable</span>
            ) : null}
          </p>
          <h3 className="mt-1 line-clamp-2 text-base font-medium leading-snug text-[var(--ms-ink)]">{listing.title}</h3>
          <p className="mt-1.5 flex items-center gap-1 text-sm text-[var(--ms-muted)]">
            <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden />
            <span className="truncate">{listing.locality}</span>
          </p>
          {icons.length ? (
            <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-[var(--ms-ink)]">
              {icons.map((f) => (
                <li key={f.label} className="flex items-center gap-1.5">
                  <f.icon className="h-4 w-4 text-[var(--ms-muted)]" strokeWidth={1.75} aria-hidden />
                  <span>{f.value}</span>
                  <span className="sr-only">{f.label}</span>
                </li>
              ))}
            </ul>
          ) : null}
          <div className="mt-auto flex items-center justify-between gap-3 border-t border-[var(--ms-line)] pt-3 text-xs text-[var(--ms-muted)]">
            <span>{titleCase(listing.property_type)}</span>
            <span className="font-mono">Ref {listing.property_code}</span>
          </div>
        </div>
      </Link>
    );
  }

  // partner
  return (
    <Link
      href={href}
      className={cn(
        "ms-card group flex flex-col overflow-hidden rounded-2xl bg-[var(--ms-surface)] shadow-[0_1px_2px_rgba(42,36,29,0.06),0_12px_32px_-20px_rgba(42,36,29,0.3)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ms-primary)] focus-visible:ring-offset-2",
        className,
      )}
    >
      <div className={cn("relative overflow-hidden bg-[var(--ms-soft)]", ratio)}>
        {image}
        <span className="absolute left-3 top-3 rounded-full bg-[var(--ms-surface)] px-3 py-1 text-xs font-medium text-[var(--ms-ink)]">
          {purposeLabel(listing)}
        </span>
      </div>
      <div className="flex flex-1 flex-col p-5">
        <p className="text-sm text-[var(--ms-muted)]">
          {titleCase(listing.property_type)} in {shortLocality(listing.locality)}
        </p>
        <h3 className="mt-1 font-display text-lg leading-snug text-[var(--ms-ink)]">{listing.title}</h3>
        {facts.length ? (
          <ul className="mt-3 flex flex-wrap gap-2">
            {facts.map((f) => (
              <li key={f} className="rounded-full bg-[var(--ms-soft)] px-2.5 py-1 text-xs font-medium text-[var(--ms-ink)]">
                {f}
              </li>
            ))}
          </ul>
        ) : null}
        <div className="mt-auto flex items-center justify-between gap-3 pt-4">
          <p className="text-base font-semibold text-[var(--ms-ink)]">{priceLabel(listing)}</p>
          <span className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--ms-line)] text-[var(--ms-ink)] transition-colors group-hover:bg-[var(--ms-primary)] group-hover:text-[var(--ms-on-primary)]">
            <ArrowUpRight className="h-4 w-4" aria-hidden />
            <span className="sr-only">View property</span>
          </span>
        </div>
      </div>
    </Link>
  );
}

function exchangeFacts(l: Listing) {
  const out: { icon: typeof Ruler; value: string; label: string }[] = [];
  const area = areaLabel(l);
  if (kindOf(l) === "residential" && l.bhk != null) out.push({ icon: BedDouble, value: `${num(l.bhk)} BHK`, label: "Bedrooms" });
  if (kindOf(l) === "residential" && l.bathrooms != null)
    out.push({ icon: Bath, value: `${num(l.bathrooms)}`, label: "Bathrooms" });
  if (area) out.push({ icon: Ruler, value: area, label: "Area" });
  if (kindOf(l) === "commercial" && l.furnishing) out.push({ icon: Sofa, value: titleCase(l.furnishing), label: "Fit-out" });
  const floor = floorLabel(l);
  if (kindOf(l) === "commercial" && floor) out.push({ icon: Layers, value: floor.replace("Floor ", "Fl "), label: "Floor" });
  return out.slice(0, 4);
}

/** Grid that looks deliberate with 1, 2 or many cards. */
export function CardGrid({
  count,
  children,
  dense = false,
  scrollOnPhone = false,
  className,
}: {
  count: number;
  children: React.ReactNode;
  dense?: boolean;
  /** On phones, a swipeable row instead of a long stack. */
  scrollOnPhone?: boolean;
  className?: string;
}) {
  const cols =
    count === 1
      ? "max-w-md"
      : count === 2
        ? "sm:grid-cols-2 max-w-4xl"
        : dense
          ? "sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
          : "sm:grid-cols-2 lg:grid-cols-3";
  const phone =
    scrollOnPhone && count > 1
      ? "-mx-5 flex snap-x overflow-x-auto px-5 pb-2 sm:mx-0 sm:grid sm:overflow-visible sm:px-0 [&>*]:w-[82%] [&>*]:shrink-0 [&>*]:snap-start sm:[&>*]:w-auto"
      : "";
  return <div className={cn("grid gap-6", cols, phone, className)}>{children}</div>;
}
