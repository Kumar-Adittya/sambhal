"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { Building2, Home, Store } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { formatInr } from "@/lib/utils";
import type { Listing } from "@/lib/types";

function Cover({
  src,
  alt,
  category,
  className,
}: {
  src?: string | null;
  alt: string;
  category?: string | null;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const show = Boolean(src) && !failed;
  const Icon = category === "commercial" ? Store : category === "industrial" ? Building2 : Home;

  if (!show) {
    return (
      <div
        className={`absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[var(--muted)] text-[var(--muted-foreground)] ${className || ""}`}
        aria-hidden
      >
        <Icon className="h-8 w-8" strokeWidth={1.5} />
        <span className="text-xs font-medium">Photo coming soon</span>
      </div>
    );
  }

  return (
    <Image
      src={src as string}
      alt={alt}
      fill
      className={`object-cover transition duration-500 group-hover:scale-[1.03] ${className || ""}`}
      sizes="(max-width:768px) 100vw, 33vw"
      onError={() => setFailed(true)}
    />
  );
}

export function ListingCard({
  listing,
  slug,
  variant = "default",
}: {
  listing: Listing;
  slug: string;
  variant?: "default" | "luxury" | "marketplace" | "professional";
}) {
  const img = listing.images?.[0] || null;
  const href = `/site/${slug}/property/${listing.id}`;
  const meta = [
    listing.bhk != null ? `${listing.bhk} BHK` : null,
    listing.area != null ? `${listing.area} ${listing.area_unit || "sqft"}` : null,
    listing.locality,
  ]
    .filter(Boolean)
    .join(" · ");

  if (variant === "luxury") {
    return (
      <Link href={href} className="group block overflow-hidden">
        <div className="relative aspect-[4/5] overflow-hidden bg-neutral-900">
          <Cover src={img} alt={listing.title} category={listing.category} className="duration-700" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 p-5 text-white">
            <p className="text-xs uppercase tracking-[0.2em] text-[var(--ms-accent)]">
              {listing.property_type}
            </p>
            <h3 className="mt-1 font-display text-xl leading-snug">{listing.title}</h3>
            <p className="mt-2 text-sm text-white/75">{meta}</p>
            <p className="mt-3 text-lg text-[var(--ms-accent)]">{formatInr(listing.price)}</p>
          </div>
        </div>
      </Link>
    );
  }

  return (
    <Link
      href={href}
      className="group block overflow-hidden rounded-xl border border-[var(--border)] bg-white transition hover:-translate-y-0.5 hover:shadow-md"
    >
      <div className="relative aspect-[16/11] overflow-hidden bg-[var(--muted)]">
        <Cover src={img} alt={listing.title} category={listing.category} />
        {listing.featured && (
          <Badge className="absolute left-3 top-3" tone="brand">
            Featured
          </Badge>
        )}
      </div>
      <div className="space-y-2 p-4">
        <div className="flex flex-wrap gap-2">
          <Badge tone="default">{listing.listing_type}</Badge>
          <Badge tone="default">{listing.category}</Badge>
        </div>
        <h3 className="line-clamp-2 text-base font-semibold text-[var(--ms-ink)]">{listing.title}</h3>
        <p className="text-sm text-[var(--muted-foreground)]">{meta}</p>
        <p className="text-lg font-semibold text-[var(--ms-primary)]">{formatInr(listing.price)}</p>
      </div>
    </Link>
  );
}
