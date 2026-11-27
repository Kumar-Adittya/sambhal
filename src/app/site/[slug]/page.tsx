import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LuxuryTemplate } from "@/components/microsite/templates/luxury";
import { MarketplaceTemplate } from "@/components/microsite/templates/marketplace";
import { ProfessionalTemplate } from "@/components/microsite/templates/professional";
import { getPublicDealer, getPublicListings, trackWebsiteEvent } from "@/lib/queries";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const dealer = await getPublicDealer(slug);
  if (!dealer) return { title: "Microsite" };
  return {
    title: dealer.seo_title || `${dealer.business_name} | Properties`,
    description: dealer.seo_description || dealer.description || undefined,
  };
}

export default async function MicrositeHomePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const dealer = await getPublicDealer(slug);
  if (!dealer) notFound();

  const listings = await getPublicListings(dealer.account_id);
  await trackWebsiteEvent({
    accountId: dealer.account_id,
    eventType: "page_view",
    path: `/site/${slug}`,
    source: "organic",
  });

  if (dealer.template_id === "marketplace") {
    return <MarketplaceTemplate dealer={dealer} listings={listings} />;
  }
  if (dealer.template_id === "professional") {
    return <ProfessionalTemplate dealer={dealer} listings={listings} />;
  }
  return <LuxuryTemplate dealer={dealer} listings={listings} />;
}
