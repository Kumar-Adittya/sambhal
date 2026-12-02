import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { dealerPhone } from "@/components/microsite/dealer-contact";
import { PrintButton } from "@/components/microsite/print-button";
import {
  getBrochureByToken,
  getPublicDealer,
  getPublicListing,
  trackWebsiteEvent,
} from "@/lib/queries";
import { sql } from "@/lib/db";
import { formatInr, isFictionalPhone, whatsappLink } from "@/lib/utils";

export default async function BrochurePage({
  params,
}: {
  params: Promise<{ slug: string; token: string }>;
}) {
  const { slug, token } = await params;
  const dealer = await getPublicDealer(slug);
  if (!dealer) notFound();

  const brochure = await getBrochureByToken(dealer.account_id, token);
  if (!brochure) notFound();

  const listing = await getPublicListing(dealer.account_id, brochure.listing_id);
  if (!listing) notFound();

  await sql(`update brochures set download_count = download_count + 1 where id = $1`, [
    brochure.id,
  ]);

  await trackWebsiteEvent({
    accountId: dealer.account_id,
    eventType: "page_view",
    path: `/site/${slug}/brochure/${token}`,
    listingId: listing.id,
    source: "brochure",
    meta: { brochure_id: brochure.id },
  });

  const images = listing.images || [];
  const phone = dealerPhone(dealer);
  const propertyUrl = `/site/${slug}/property/${listing.id}`;

  return (
    <div className="min-h-screen bg-[#f7f4ee] text-[var(--ms-ink)] print:bg-white">
      <div className="mx-auto max-w-3xl px-5 py-8 print:px-0 print:py-0">
        <div className="mb-6 flex items-center justify-between gap-4 print:hidden">
          <Link href={propertyUrl} className="text-sm text-[var(--ms-primary)]">
            ← Property page
          </Link>
          <div className="flex gap-2">
            <PrintButton label="Print / Save PDF" />
            {isFictionalPhone(phone) ? null : (
            <a
              href={whatsappLink(
                phone,
                `Hi ${dealer.business_name}, I saw the brochure for ${listing.title}. Please share more details.`,
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-md bg-[#25D366] px-3 py-1.5 text-sm font-medium text-white"
            >
              WhatsApp
            </a>
            )}
          </div>
        </div>

        <article className="overflow-hidden rounded-2xl border border-[var(--border)] bg-white shadow-sm print:rounded-none print:border-0 print:shadow-none">
          <div className="flex items-center justify-between border-b border-[var(--border)] px-6 py-4">
            <div>
              <p className="font-display text-2xl text-[var(--ms-primary)]">{dealer.business_name}</p>
              <p className="text-xs text-[var(--muted-foreground)]">{dealer.city} · Property brochure</p>
            </div>
            <p className="text-xs text-[var(--muted-foreground)]">{listing.property_code}</p>
          </div>

          <div className="relative aspect-[16/9]">
            <Image
              src={
                images[0] ||
                "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?w=1200&q=80"
              }
              alt={listing.title}
              fill
              className="object-cover"
              sizes="800px"
              priority
            />
          </div>

          <div className="space-y-5 px-6 py-6">
            <div>
              <h1 className="font-display text-3xl">{listing.title}</h1>
              <p className="mt-1 text-[var(--muted-foreground)]">
                {listing.locality}, {listing.city}
                {listing.address ? ` · ${listing.address}` : ""}
              </p>
              <p className="mt-3 font-display text-3xl text-[var(--ms-primary)]">
                {formatInr(listing.price)}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                ["Type", listing.property_type],
                ["BHK", listing.bhk != null ? String(listing.bhk) : "—"],
                [
                  "Area",
                  listing.area != null ? `${listing.area} ${listing.area_unit || "sqft"}` : "—",
                ],
                ["Furnishing", listing.furnishing || "—"],
              ].map(([label, value]) => (
                <div key={label} className="rounded-lg bg-[var(--muted)] p-3">
                  <p className="text-xs text-[var(--muted-foreground)]">{label}</p>
                  <p className="font-medium">{value}</p>
                </div>
              ))}
            </div>

            {listing.description && (
              <div>
                <h2 className="font-display text-xl">Overview</h2>
                <p className="mt-2 text-sm leading-relaxed text-[var(--muted-foreground)]">
                  {listing.description}
                </p>
              </div>
            )}

            {listing.amenities && listing.amenities.length > 0 && (
              <div>
                <h2 className="font-display text-xl">Amenities</h2>
                <p className="mt-2 text-sm text-[var(--muted-foreground)]">{listing.amenities.join(" · ")}</p>
              </div>
            )}

            {images.length > 1 && (
              <div className="grid gap-3 sm:grid-cols-2 print:break-inside-avoid">
                {images.slice(1, 5).map((src) => (
                  <div key={src} className="relative aspect-[16/10] overflow-hidden rounded-lg">
                    <Image src={src} alt="" fill className="object-cover" sizes="400px" />
                  </div>
                ))}
              </div>
            )}

            <div className="rounded-xl border border-[var(--border)] p-4 print:break-inside-avoid">
              <h2 className="font-display text-xl">Contact dealer</h2>
              <p className="mt-1 text-sm font-medium">{dealer.owner_name}</p>
              <p className="text-sm text-[var(--muted-foreground)]">{dealer.business_name}</p>
              <p className="mt-2 text-sm">{phone}</p>
              {(dealer.contact_email || dealer.email) && (
                <p className="text-sm text-[var(--muted-foreground)]">{dealer.contact_email || dealer.email}</p>
              )}
              {dealer.business_address && (
                <p className="text-sm text-[var(--muted-foreground)]">{dealer.business_address}</p>
              )}
            </div>

            <p className="text-center text-xs text-[var(--muted-foreground)]">
              Open {propertyUrl} · Powered by Sambhaal
            </p>
          </div>
        </article>
      </div>
    </div>
  );
}
