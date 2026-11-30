import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { CtaBar } from "@/components/microsite/cta-bar";
import { dealerPhone } from "@/components/microsite/dealer-contact";
import { EnquiryForm, SiteVisitForm, CallbackForm } from "@/components/microsite/lead-forms";
import { ListingCard } from "@/components/microsite/listing-card";
import {
  getPublicDealer,
  getPublicListing,
  getPublicListings,
  trackWebsiteEvent,
} from "@/lib/queries";
import { resolveEnquirySource } from "@/lib/integrations/portals/attribution";
import { formatInr } from "@/lib/utils";

function one(value: string | string[] | undefined) {
  if (Array.isArray(value)) return value[0];
  return value;
}

export default async function PropertyDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string; id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { slug, id } = await params;
  const sp = await searchParams;
  const qrParam = one(sp.qr);
  const enquirySource = resolveEnquirySource({
    qr: qrParam,
    src: one(sp.src),
    source: one(sp.source),
    utm_source: one(sp.utm_source),
    fallback: "website",
  });
  const dealer = await getPublicDealer(slug);
  if (!dealer) notFound();

  const listing = await getPublicListing(dealer.account_id, id);
  if (!listing) notFound();

  if (qrParam) {
    const { recordQrScan } = await import("@/lib/qr-server");
    await recordQrScan(qrParam, dealer.account_id);
  }

  await trackWebsiteEvent({
    accountId: dealer.account_id,
    eventType: qrParam ? "qr_scan" : "page_view",
    path: `/site/${slug}/property/${id}`,
    listingId: listing.id,
    source: enquirySource,
    meta: qrParam ? { qr_id: qrParam } : { attribution: enquirySource },
  });

  const similar = (
    await getPublicListings(dealer.account_id, {
      locality: listing.locality,
      category: listing.category,
    })
  )
    .filter((l) => l.id !== listing.id)
    .slice(0, 3);

  const images =
    listing.images?.length
      ? listing.images
      : ["https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?w=1200&q=80"];
  const phone = dealerPhone(dealer);

  const specs: { label: string; value: string }[] = [
    { label: "Type", value: listing.property_type },
    { label: "Listing", value: listing.listing_type },
    { label: "Category", value: listing.category },
    { label: "BHK", value: listing.bhk != null ? String(listing.bhk) : "—" },
    { label: "Bathrooms", value: listing.bathrooms != null ? String(listing.bathrooms) : "—" },
    {
      label: "Area",
      value: listing.area != null ? `${listing.area} ${listing.area_unit || "sqft"}` : "—",
    },
    {
      label: "Carpet",
      value: listing.carpet_area != null ? `${listing.carpet_area} sqft` : "—",
    },
    { label: "Furnishing", value: listing.furnishing || "—" },
    { label: "Floor", value: listing.floor_no || "—" },
    { label: "Availability", value: listing.availability.replace(/_/g, " ") },
  ];

  return (
    <div className="min-h-screen bg-[var(--background)] pb-16">
      <header className="border-b border-[var(--border)] bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 md:px-6">
          <Link href={`/site/${slug}`} className="font-display text-xl text-[var(--ms-primary)]">
            {dealer.business_name}
          </Link>
          <Link href={`/site/${slug}/search`} className="text-sm text-[var(--muted-foreground)]">
            Back to search
          </Link>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-4 py-8 md:px-6">
        <div className="grid gap-3 md:grid-cols-2">
          <div className="relative aspect-[16/11] overflow-hidden rounded-xl bg-[var(--muted)] md:row-span-2 md:aspect-auto md:min-h-[420px]">
            <Image
              src={images[0]}
              alt={listing.title}
              fill
              className="object-cover"
              priority
              sizes="(max-width:768px) 100vw, 60vw"
            />
          </div>
          {images.slice(1, 3).map((src) => (
            <div
              key={src}
              className="relative aspect-[16/10] overflow-hidden rounded-xl bg-[var(--muted)]"
            >
              <Image src={src} alt="" fill className="object-cover" sizes="(max-width:768px) 100vw, 30vw" />
            </div>
          ))}
        </div>

        <div className="mt-8 grid gap-10 lg:grid-cols-[1.2fr_0.8fr]">
          <div>
            <div className="flex flex-wrap gap-2">
              <Badge tone="brand">{listing.property_code}</Badge>
              <Badge>{listing.listing_type}</Badge>
              {listing.featured && <Badge tone="warning">Featured</Badge>}
            </div>
            <h1 className="mt-3 font-display text-3xl text-[var(--ms-primary)] md:text-4xl">
              {listing.title}
            </h1>
            <p className="mt-2 text-[var(--muted-foreground)]">
              {listing.locality}, {listing.city}
              {listing.address ? ` · ${listing.address}` : ""}
            </p>
            <p className="mt-4 text-3xl font-semibold text-[var(--ms-ink)]">
              {formatInr(listing.price)}
              {listing.negotiable ? (
                <span className="ml-2 text-sm font-normal text-[var(--muted-foreground)]">Negotiable</span>
              ) : null}
            </p>

            <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3">
              {specs.map((s) => (
                <div key={s.label} className="rounded-lg border border-[var(--border)] bg-white px-3 py-3">
                  <p className="text-xs uppercase tracking-wide text-[var(--muted-foreground)]">{s.label}</p>
                  <p className="mt-1 text-sm font-medium capitalize">{s.value}</p>
                </div>
              ))}
            </div>

            {listing.description && (
              <div className="mt-8">
                <h2 className="font-display text-2xl text-[var(--ms-primary)]">About this property</h2>
                <p className="mt-3 leading-relaxed text-[var(--muted-foreground)]">{listing.description}</p>
              </div>
            )}

            {listing.amenities && listing.amenities.length > 0 && (
              <div className="mt-8">
                <h2 className="font-display text-2xl text-[var(--ms-primary)]">Amenities</h2>
                <ul className="mt-3 flex flex-wrap gap-2">
                  {listing.amenities.map((a) => (
                    <li
                      key={a}
                      className="rounded-md border border-[var(--border)] bg-white px-3 py-1.5 text-sm"
                    >
                      {a}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="mt-10 rounded-xl border border-[var(--border)] bg-white p-5">
              <h2 className="font-display text-xl text-[var(--ms-primary)]">Listed by</h2>
              <p className="mt-2 text-lg font-medium">{dealer.owner_name}</p>
              <p className="text-sm text-[var(--muted-foreground)]">{dealer.business_name}</p>
              <p className="mt-2 text-sm">{dealer.contact_phone || dealer.mobile}</p>
              {(dealer.contact_email || dealer.email) && (
                <p className="text-sm text-[var(--muted-foreground)]">{dealer.contact_email || dealer.email}</p>
              )}
            </div>
          </div>

          <aside className="space-y-6">
            <div className="sticky top-4 space-y-6">
              <CtaBar
                accountId={dealer.account_id}
                slug={slug}
                phone={phone}
                businessName={dealer.business_name}
                listingId={listing.id}
                listingTitle={listing.title}
              />
              <div className="rounded-xl border border-[var(--border)] bg-white p-5 shadow-sm">
                <h3 className="mb-3 font-display text-lg">Send an enquiry</h3>
                <EnquiryForm
                  accountId={dealer.account_id}
                  slug={slug}
                  listingId={listing.id}
                  source={enquirySource}
                />
              </div>
              <details className="rounded-xl border border-[var(--border)] bg-white p-5">
                <summary className="cursor-pointer font-medium">Schedule site visit</summary>
                <div className="mt-4">
                  <SiteVisitForm accountId={dealer.account_id} slug={slug} listingId={listing.id} />
                </div>
              </details>
              <details className="rounded-xl border border-[var(--border)] bg-white p-5">
                <summary className="cursor-pointer font-medium">Request callback</summary>
                <div className="mt-4">
                  <CallbackForm accountId={dealer.account_id} slug={slug} listingId={listing.id} />
                </div>
              </details>
            </div>
          </aside>
        </div>

        {similar.length > 0 && (
          <section className="mt-14">
            <h2 className="font-display text-2xl text-[var(--ms-primary)]">Similar properties</h2>
            <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {similar.map((item) => (
                <ListingCard key={item.id} listing={item} slug={slug} />
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
