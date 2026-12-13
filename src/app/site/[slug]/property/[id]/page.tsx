import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Bath,
  BedDouble,
  Building2,
  Check,
  ChevronRight,
  Layers,
  Mail,
  MapPin,
  Phone,
  Ruler,
  Sofa,
} from "lucide-react";
import { CtaBar } from "@/components/microsite/cta-bar";
import { dealerPhone } from "@/components/microsite/dealer-contact";
import { EnquiryForm } from "@/components/microsite/lead-forms";
import { ListingCard } from "@/components/microsite/listing-card";
import { PropertyGallery } from "@/components/microsite/property-gallery";
import {
  getPublicDealer,
  getPublicListing,
  getPublicListings,
  trackWebsiteEvent,
} from "@/lib/queries";
import { resolveEnquirySource } from "@/lib/integrations/portals/attribution";
import { formatInr, formatPropertyAddress, isFictionalPhone } from "@/lib/utils";

/** "2200.00" -> "2,200", "2.0" -> "2". Display only. */
function num(value: number | string | null | undefined) {
  if (value == null || value === "") return null;
  const n = Number(value);
  if (Number.isNaN(n)) return String(value);
  return new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(n);
}

function label(value: string | null | undefined) {
  if (!value) return null;
  const text = value.replace(/[_-]+/g, " ").trim();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function displayPhone(raw: string | null | undefined) {
  const digits = String(raw ?? "").replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) {
    return `+91 ${digits.slice(2, 7)} ${digits.slice(7)}`;
  }
  if (digits.length === 10) return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
  return raw || null;
}

const LISTING_VERB: Record<string, string> = {
  sale: "For sale",
  buy: "For sale",
  sell: "For sale",
  rent: "For rent",
  lease: "For lease",
};

const INTENT_FOR_LISTING: Record<string, string> = { rent: "rent", lease: "lease" };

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

  // Only real listing photos — never a shared stock fallback (that made every empty listing look identical).
  const images = Array.isArray(listing.images) ? listing.images.filter(Boolean) : [];
  const { listTenantFiles, toClientAsset } = await import("@/lib/storage/media-service");
  const floorPlans = (
    await listTenantFiles(dealer.account_id, {
      module: "properties",
      entityType: "listing",
      entityId: listing.id,
      role: "floor_plan",
    }).catch(() => [])
  )
    .filter((f) => f.visibility === "public")
    .map(toClientAsset);
  const phone = dealerPhone(dealer);
  const contactPhone = dealer.contact_phone || dealer.mobile;
  const contactEmail = dealer.contact_email || dealer.email;
  const phoneIsDemo = isFictionalPhone(contactPhone);
  const listingKey = (listing.listing_type || "").toLowerCase();
  const listingVerb = LISTING_VERB[listingKey] ?? label(listing.listing_type);
  const unit = listing.area_unit || "sqft";

  // Headline facts: only the ones this listing actually has.
  const highlights = [
    listing.bhk != null && { icon: BedDouble, value: `${num(listing.bhk)} BHK`, label: "Bedrooms" },
    listing.bathrooms != null && {
      icon: Bath,
      value: num(listing.bathrooms),
      label: Number(listing.bathrooms) === 1 ? "Bathroom" : "Bathrooms",
    },
    listing.area != null && { icon: Ruler, value: `${num(listing.area)} ${unit}`, label: "Super area" },
    listing.carpet_area != null && { icon: Ruler, value: `${num(listing.carpet_area)} sqft`, label: "Carpet area" },
    listing.floor_no && {
      icon: Layers,
      value: listing.total_floors ? `${listing.floor_no} of ${listing.total_floors}` : listing.floor_no,
      label: "Floor",
    },
    listing.furnishing && { icon: Sofa, value: label(listing.furnishing), label: "Furnishing" },
  ]
    .filter(Boolean)
    .slice(0, 4) as { icon: typeof Ruler; value: string; label: string }[];

  const details = [
    { label: "Property type", value: label(listing.property_type) },
    { label: "Category", value: label(listing.category) },
    { label: "Listing", value: listingVerb },
    { label: "Availability", value: label(listing.availability) },
    { label: "Bedrooms", value: listing.bhk != null ? `${num(listing.bhk)} BHK` : null },
    { label: "Bathrooms", value: num(listing.bathrooms) },
    { label: "Super area", value: listing.area != null ? `${num(listing.area)} ${unit}` : null },
    { label: "Carpet area", value: listing.carpet_area != null ? `${num(listing.carpet_area)} sqft` : null },
    { label: "Built-up area", value: listing.builtup_area != null ? `${num(listing.builtup_area)} sqft` : null },
    { label: "Furnishing", value: label(listing.furnishing) },
    {
      label: "Floor",
      value: listing.floor_no
        ? listing.total_floors
          ? `${listing.floor_no} of ${listing.total_floors}`
          : listing.floor_no
        : null,
    },
    { label: "Property ID", value: listing.property_code },
  ].filter((d): d is { label: string; value: string } => Boolean(d.value));

  const initials = (dealer.owner_name || dealer.business_name)
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const sectionTitle = "font-display text-[22px] leading-tight text-[var(--ms-ink)]";

  return (
    <div className="min-h-screen bg-[var(--background)] pb-28 lg:pb-20">
      <header className="sticky top-0 z-40 border-b border-[var(--border)] bg-white/85 backdrop-blur supports-[backdrop-filter]:bg-white/70">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 md:px-6">
          <Link href={`/site/${slug}`} className="flex min-w-0 items-center gap-2.5">
            {dealer.logo_url ? (
              <Image
                src={dealer.logo_url}
                alt=""
                width={32}
                height={32}
                className="h-8 w-8 shrink-0 rounded-md object-cover"
              />
            ) : null}
            <span className="truncate font-display text-xl text-[var(--ms-primary)]">{dealer.business_name}</span>
          </Link>
          <Link
            href={`/site/${slug}/search`}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm text-[var(--muted-foreground)] transition hover:bg-[var(--muted)] hover:text-[var(--ms-ink)]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden />
            <span className="hidden sm:inline">All properties</span>
            <span className="sm:hidden">Back</span>
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 md:px-6">
        <nav aria-label="Breadcrumb" className="hidden py-4 text-[13px] text-[var(--muted-foreground)] md:block">
          <ol className="flex flex-wrap items-center gap-1">
            <li>
              <Link href={`/site/${slug}`} className="hover:text-[var(--ms-ink)]">
                Home
              </Link>
            </li>
            <ChevronRight className="h-3.5 w-3.5" aria-hidden />
            <li>
              <Link href={`/site/${slug}/search`} className="hover:text-[var(--ms-ink)]">
                Properties
              </Link>
            </li>
            <ChevronRight className="h-3.5 w-3.5" aria-hidden />
            <li className="truncate text-[var(--ms-ink)]" aria-current="page">
              {listing.title}
            </li>
          </ol>
        </nav>

        <PropertyGallery images={images} title={listing.title} />

        <div className="mt-6 grid gap-10 md:mt-8 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-12">
          <div className="min-w-0">
            {/* Title block */}
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium uppercase tracking-[0.08em] text-[var(--muted-foreground)]">
              <span className="text-[var(--ms-accent)]">{listingVerb}</span>
              <span aria-hidden>·</span>
              <span>{label(listing.property_type)}</span>
              {listing.featured && (
                <>
                  <span aria-hidden>·</span>
                  <span className="text-[var(--ms-ink)]">Featured</span>
                </>
              )}
            </div>
            <h1 className="mt-2 text-balance font-display text-[30px] leading-[1.15] text-[var(--ms-ink)] md:text-[40px]">
              {listing.title}
            </h1>
            <p className="mt-3 flex items-start gap-1.5 text-[15px] text-[var(--muted-foreground)]">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              <span>
                {formatPropertyAddress({
                  address: listing.address,
                  locality: listing.locality,
                  city: listing.city,
                })}
              </span>
            </p>

            <div className="mt-6 flex flex-wrap items-end gap-x-3 gap-y-1 lg:hidden">
              <p className="text-[28px] font-semibold leading-none tracking-tight text-[var(--ms-ink)]">
                {formatInr(listing.price)}
              </p>
              {listing.negotiable && (
                <span className="pb-0.5 text-sm text-[var(--muted-foreground)]">Negotiable</span>
              )}
            </div>

            {/* Key facts */}
            {highlights.length > 0 && (
              <dl
                className={`mt-8 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--border)] ${
                  highlights.length >= 4 ? "sm:grid-cols-4" : highlights.length === 3 ? "sm:grid-cols-3" : ""
                }`}
              >
                {highlights.map((h) => (
                  <div key={h.label} className="flex flex-col gap-2 bg-white p-4">
                    <h.icon className="h-[18px] w-[18px] text-[var(--muted-foreground)]" aria-hidden />
                    <div className="flex flex-col-reverse">
                      <dt className="text-xs text-[var(--muted-foreground)]">{h.label}</dt>
                      <dd className="text-[15px] font-semibold text-[var(--ms-ink)]">{h.value}</dd>
                    </div>
                  </div>
                ))}
              </dl>
            )}

            {listing.description && (
              <section className="mt-10 border-t border-[var(--border)] pt-8">
                <h2 className={sectionTitle}>About this property</h2>
                <p className="mt-3 max-w-prose whitespace-pre-line text-[15px] leading-7 text-[var(--ms-ink)] opacity-80">
                  {listing.description}
                </p>
              </section>
            )}

            <section className="mt-10 border-t border-[var(--border)] pt-8">
              <h2 className={sectionTitle}>Property details</h2>
              <dl className="mt-4 grid gap-x-10 sm:grid-cols-2">
                {details.map((d) => (
                  <div
                    key={d.label}
                    className="flex items-baseline justify-between gap-4 border-b border-[var(--border)] py-3 text-sm"
                  >
                    <dt className="text-[var(--muted-foreground)]">{d.label}</dt>
                    <dd className="text-right font-medium text-[var(--ms-ink)]">{d.value}</dd>
                  </div>
                ))}
              </dl>
            </section>

            {listing.amenities && listing.amenities.length > 0 && (
              <section className="mt-10 border-t border-[var(--border)] pt-8">
                <h2 className={sectionTitle}>Amenities</h2>
                <ul className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3">
                  {listing.amenities.map((a) => (
                    <li key={a} className="flex items-center gap-2.5 text-sm text-[var(--ms-ink)]">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--muted)]">
                        <Check className="h-3.5 w-3.5 text-[var(--ms-primary)]" aria-hidden />
                      </span>
                      {a}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {floorPlans.length > 0 && (
              <section className="mt-10 border-t border-[var(--border)] pt-8">
                <h2 className={sectionTitle}>Floor plans</h2>
                <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {floorPlans.map((f) => (
                    <li key={f.id}>
                      <a
                        href={f.url}
                        target="_blank"
                        rel="noreferrer"
                        className="block overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--muted)]"
                      >
                        {f.mime_type.startsWith("image/") ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={f.thumbnail_url || f.url}
                            alt={f.name || "Floor plan"}
                            loading="lazy"
                            className="aspect-[4/3] w-full object-contain"
                          />
                        ) : (
                          <span className="flex aspect-[4/3] w-full items-center justify-center text-sm text-[var(--ms-ink)]">
                            Floor plan (PDF)
                          </span>
                        )}
                      </a>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {/* Listed by */}
            <section className="mt-10 border-t border-[var(--border)] pt-8">
              <h2 className={sectionTitle}>Listed by</h2>
              <div className="mt-4 flex flex-col gap-5 rounded-xl border border-[var(--border)] bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-4">
                  {dealer.profile_photo_url ? (
                    <Image
                      src={dealer.profile_photo_url}
                      alt=""
                      width={56}
                      height={56}
                      className="h-14 w-14 rounded-full object-cover"
                    />
                  ) : (
                    <span
                      className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[var(--ms-primary)] text-base font-semibold text-white"
                      aria-hidden
                    >
                      {initials}
                    </span>
                  )}
                  <div className="min-w-0">
                    <p className="text-base font-semibold text-[var(--ms-ink)]">{dealer.owner_name}</p>
                    <p className="flex items-center gap-1.5 text-sm text-[var(--muted-foreground)]">
                      <Building2 className="h-3.5 w-3.5" aria-hidden />
                      {dealer.business_name}
                      {dealer.city ? ` · ${dealer.city}` : ""}
                    </p>
                  </div>
                </div>
                <div className="flex flex-col gap-1.5 text-sm sm:items-end">
                  {contactPhone &&
                    (phoneIsDemo ? (
                      <span className="flex items-center gap-2 text-[var(--muted-foreground)]">
                        <Phone className="h-3.5 w-3.5" aria-hidden />
                        {displayPhone(contactPhone)}
                      </span>
                    ) : (
                      <a
                        href={`tel:+${String(contactPhone).replace(/\D/g, "")}`}
                        className="flex items-center gap-2 text-[var(--ms-ink)] hover:underline"
                      >
                        <Phone className="h-3.5 w-3.5" aria-hidden />
                        {displayPhone(contactPhone)}
                      </a>
                    ))}
                  {contactEmail && (
                    <a
                      href={`mailto:${contactEmail}`}
                      className="flex items-center gap-2 text-[var(--muted-foreground)] hover:text-[var(--ms-ink)] hover:underline"
                    >
                      <Mail className="h-3.5 w-3.5" aria-hidden />
                      {contactEmail}
                    </a>
                  )}
                </div>
              </div>
            </section>
          </div>

          {/* Enquiry rail */}
          <aside id="enquire" className="scroll-mt-20">
            <div className="space-y-4 lg:sticky lg:top-24">
              <div className="rounded-2xl border border-[var(--border)] bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04),0_8px_24px_-12px_rgba(16,24,40,0.12)]">
                <div className="hidden border-b border-[var(--border)] px-5 pb-4 pt-5 lg:block">
                  <p className="text-xs font-medium uppercase tracking-[0.08em] text-[var(--muted-foreground)]">
                    {listingVerb}
                  </p>
                  <div className="mt-1 flex items-end gap-2">
                    <p className="text-[30px] font-semibold leading-none tracking-tight text-[var(--ms-ink)]">
                      {formatInr(listing.price)}
                    </p>
                    {listing.negotiable && (
                      <span className="pb-0.5 text-sm text-[var(--muted-foreground)]">Negotiable</span>
                    )}
                  </div>
                </div>
                <div className="p-5">
                  <h2 className="font-display text-lg text-[var(--ms-ink)]">Enquire about this property</h2>
                  <p className="mb-4 mt-1 text-sm text-[var(--muted-foreground)]">
                    {dealer.owner_name} will get back to you shortly.
                  </p>
                  <EnquiryForm
                    accountId={dealer.account_id}
                    slug={slug}
                    listingId={listing.id}
                    source={enquirySource}
                    intentDefault={INTENT_FOR_LISTING[listingKey] ?? "buy"}
                  />
                </div>
              </div>
              <div className="rounded-2xl border border-[var(--border)] bg-white p-4">
                <p className="mb-3 text-xs font-medium uppercase tracking-[0.08em] text-[var(--muted-foreground)]">
                  Or reach out another way
                </p>
                <CtaBar
                  layout="stack"
                  accountId={dealer.account_id}
                  slug={slug}
                  phone={phone}
                  businessName={dealer.business_name}
                  listingId={listing.id}
                  listingTitle={listing.title}
                />
              </div>
            </div>
          </aside>
        </div>

        {similar.length > 0 && (
          <section className="mt-16 border-t border-[var(--border)] pt-10">
            <div className="flex items-end justify-between gap-4">
              <div>
                <h2 className={sectionTitle}>Similar properties</h2>
                <p className="mt-1 text-sm text-[var(--muted-foreground)]">More in {listing.locality}</p>
              </div>
              <Link
                href={`/site/${slug}/search`}
                className="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-[var(--ms-primary)] hover:underline"
              >
                View all <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
            </div>
            <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {similar.map((item) => (
                <ListingCard key={item.id} listing={item} slug={slug} />
              ))}
            </div>
          </section>
        )}
      </main>

      {/* Mobile: price + enquire, always in reach */}
      <div className="ms-mobile-bar fixed inset-x-0 bottom-0 z-40 border-t border-[var(--border)] bg-white/95 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur lg:hidden">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="truncate text-lg font-semibold leading-tight text-[var(--ms-ink)]">
              {formatInr(listing.price)}
            </p>
            <p className="truncate text-xs text-[var(--muted-foreground)]">
              {listingVerb}
              {listing.negotiable ? " · Negotiable" : ""}
            </p>
          </div>
          <a
            href="#enquire"
            className="inline-flex h-11 shrink-0 items-center justify-center rounded-md bg-[var(--ms-primary)] px-5 text-sm font-medium text-white transition hover:opacity-90"
          >
            Enquire now
          </a>
        </div>
      </div>
    </div>
  );
}
