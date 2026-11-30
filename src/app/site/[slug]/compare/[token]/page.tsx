import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CtaBar } from "@/components/microsite/cta-bar";
import { dealerPhone } from "@/components/microsite/dealer-contact";
import {
  getComparisonByToken,
  getListingsByIds,
  getPublicDealer,
  trackWebsiteEvent,
} from "@/lib/queries";
import { formatInr } from "@/lib/utils";
import type { Listing } from "@/lib/types";

const ROWS: { label: string; render: (l: Listing) => string }[] = [
  { label: "Price", render: (l) => formatInr(l.price) },
  { label: "Type", render: (l) => l.property_type },
  { label: "Listing", render: (l) => l.listing_type },
  { label: "Category", render: (l) => l.category },
  { label: "Locality", render: (l) => `${l.locality}, ${l.city}` },
  { label: "BHK", render: (l) => (l.bhk != null ? String(l.bhk) : "—") },
  {
    label: "Bathrooms",
    render: (l) => (l.bathrooms != null ? String(l.bathrooms) : "—"),
  },
  {
    label: "Area",
    render: (l) => (l.area != null ? `${l.area} ${l.area_unit || "sqft"}` : "—"),
  },
  {
    label: "Carpet area",
    render: (l) => (l.carpet_area != null ? `${l.carpet_area} sqft` : "—"),
  },
  { label: "Furnishing", render: (l) => l.furnishing || "—" },
  { label: "Floor", render: (l) => l.floor_no || "—" },
  {
    label: "Availability",
    render: (l) => l.availability.replace(/_/g, " "),
  },
  {
    label: "Amenities",
    render: (l) => (l.amenities?.length ? l.amenities.join(", ") : "—"),
  },
];

export default async function ComparePage({
  params,
}: {
  params: Promise<{ slug: string; token: string }>;
}) {
  const { slug, token } = await params;
  const dealer = await getPublicDealer(slug);
  if (!dealer) notFound();

  const comparison = await getComparisonByToken(dealer.account_id, token);
  if (!comparison) notFound();

  const listings = await getListingsByIds(dealer.account_id, comparison.listing_ids);
  if (!listings.length) notFound();

  const ordered = comparison.listing_ids
    .map((id) => listings.find((l) => l.id === id))
    .filter((l): l is Listing => Boolean(l));

  await trackWebsiteEvent({
    accountId: dealer.account_id,
    eventType: "page_view",
    path: `/site/${slug}/compare/${token}`,
    source: "website",
    meta: { comparison_id: comparison.id },
  });

  const phone = dealerPhone(dealer);

  return (
    <div className="min-h-screen bg-[var(--background)]">
      <header className="border-b border-[var(--border)] bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 md:px-6">
          <div>
            <Link href={`/site/${slug}`} className="font-display text-xl text-[var(--ms-primary)]">
              {dealer.business_name}
            </Link>
            <p className="text-xs text-[var(--muted-foreground)]">Property comparison</p>
          </div>
          <Link href={`/site/${slug}/search`} className="text-sm text-[var(--muted-foreground)]">
            Browse listings
          </Link>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-4 py-8 md:px-6">
        <h1 className="font-display text-3xl text-[var(--ms-primary)]">Compare side by side</h1>
        <p className="mt-2 text-[var(--muted-foreground)]">
          Shared shortlist from {dealer.owner_name} · {ordered.length} properties
        </p>

        <div className="mt-8 overflow-x-auto rounded-xl border border-[var(--border)] bg-white shadow-sm">
          <table className="min-w-full border-collapse text-sm">
            <thead>
              <tr>
                <th className="sticky left-0 z-10 min-w-[140px] bg-[var(--muted)] p-4 text-left font-medium text-[var(--muted-foreground)]">
                  Feature
                </th>
                {ordered.map((l) => (
                  <th key={l.id} className="min-w-[220px] p-4 text-left align-top">
                    <div className="relative mb-3 aspect-[16/10] overflow-hidden rounded-lg bg-[var(--muted)]">
                      <Image
                        src={
                          l.images?.[0] ||
                          "https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?w=800&q=80"
                        }
                        alt={l.title}
                        fill
                        className="object-cover"
                        sizes="220px"
                      />
                    </div>
                    <Link
                      href={`/site/${slug}/property/${l.id}`}
                      className="font-semibold text-[var(--ms-ink)] hover:text-[var(--ms-primary)]"
                    >
                      {l.title}
                    </Link>
                    <p className="mt-1 text-xs text-[var(--muted-foreground)]">{l.property_code}</p>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ROWS.map((row) => (
                <tr key={row.label} className="border-t border-[var(--border)]">
                  <th className="sticky left-0 bg-[var(--muted)] p-4 text-left font-medium text-[var(--muted-foreground)]">
                    {row.label}
                  </th>
                  {ordered.map((l) => (
                    <td key={l.id + row.label} className="p-4 capitalize text-[var(--ms-ink)]">
                      {row.render(l)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-10">
          <CtaBar
            accountId={dealer.account_id}
            slug={slug}
            phone={phone}
            businessName={dealer.business_name}
          />
        </div>
      </div>
    </div>
  );
}
