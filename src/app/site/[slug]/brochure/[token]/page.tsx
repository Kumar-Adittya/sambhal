import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { PrintButton } from "@/components/microsite/print-button";
import { BrochureDocument } from "@/components/brochures/brochure-document";
import { brochureListing, publicDealer } from "@/components/brochures/brochure-data";
import { buildView, mergeDetails, prefillFromListing, type BrochureDetails } from "@/components/brochures/brochure-model";
import { getBrochureByToken, getPublicDealer, getPublicListing, trackWebsiteEvent } from "@/lib/queries";
import { sql } from "@/lib/db";
import { formatDate, isFictionalPhone, whatsappLink } from "@/lib/utils";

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

  // Same visibility rule as before: only active, unsold, published properties.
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

  const full = (await brochureListing(dealer.account_id, listing.id)) || { ...listing, project_name: null };
  const d = await publicDealer(dealer);
  const values = mergeDetails(prefillFromListing(full, d), (brochure.details || null) as BrochureDetails | null);
  const view = buildView(values, {
    listing: full,
    dealer: d,
    dated: formatDate(brochure.updated_at || brochure.generated_at),
  });
  const phone = values.contact_whatsapp || values.contact_phone;
  const wa =
    phone && !isFictionalPhone(phone)
      ? whatsappLink(phone, `Hi ${dealer.business_name}, I saw the brochure for ${view.title} (${view.ref}). Please share more details.`)
      : undefined;
  const tel = values.contact_phone ? `tel:${values.contact_phone.replace(/[^\d+]/g, "")}` : undefined;
  const propertyUrl = `/site/${slug}/property/${listing.id}`;

  return (
    <div className="min-h-screen bg-muted print:bg-card">
      <div className="mx-auto max-w-[880px] px-3 py-5 sm:px-5 sm:py-8 print:max-w-none print:p-0">
        <div className="mb-4 flex items-center justify-between gap-4 print:hidden">
          <Link
            href={propertyUrl}
            className="inline-flex items-center gap-1 rounded-sm text-sm font-medium text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden /> Property page
          </Link>
          <PrintButton label="Save as PDF" />
        </div>
        <BrochureDocument
          view={view}
          accent={dealer.primary_color}
          waHref={wa}
          telHref={tel}
          className="rounded-xl border border-border shadow-xs print:rounded-none print:border-0 print:shadow-none"
        />
      </div>
    </div>
  );
}
