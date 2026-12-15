import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { buildSiteCtx } from "@/components/microsite/site/site-context";
import { MicrositeHome } from "@/components/microsite/site/themes";
import { readSiteConfig } from "@/components/microsite/site-model";
import { listProjects } from "@/lib/brands";
import { getPublicDealer, getPublicListings, trackWebsiteEvent } from "@/lib/queries";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const dealer = await getPublicDealer(slug);
  if (!dealer) return { title: "Properties" };
  const config = readSiteConfig(dealer.sections as Record<string, unknown> | null);
  const title = dealer.seo_title || `${dealer.business_name} | Properties${dealer.city ? ` in ${dealer.city}` : ""}`;
  const description = dealer.seo_description || dealer.hero_subtitle || dealer.description || undefined;
  const image = config.share_image || dealer.banner_images?.find(Boolean) || undefined;
  return {
    title,
    description,
    alternates: { canonical: `/site/${slug}` },
    openGraph: {
      type: "website",
      title,
      description,
      siteName: dealer.business_name,
      url: `/site/${slug}`,
      images: image ? [{ url: image }] : undefined,
    },
    twitter: { card: image ? "summary_large_image" : "summary", title, description, images: image ? [image] : undefined },
  };
}

export default async function MicrositeHomePage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  const qrParam = typeof sp.qr === "string" ? sp.qr : undefined;
  const dealer = await getPublicDealer(slug);
  if (!dealer) notFound();

  const [listings, projects] = await Promise.all([
    getPublicListings(dealer.account_id),
    listProjects(dealer.account_id).catch(() => []),
  ]);

  if (qrParam) {
    const { recordQrScan } = await import("@/lib/qr-server");
    await recordQrScan(qrParam, dealer.account_id);
  }

  await trackWebsiteEvent({
    accountId: dealer.account_id,
    eventType: qrParam ? "qr_scan" : "page_view",
    path: `/site/${slug}`,
    source: qrParam ? "qr" : "organic",
    meta: qrParam ? { qr_id: qrParam } : undefined,
  });

  const ctx = buildSiteCtx(dealer, listings, projects);

  // Structured data from real profile fields only.
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "RealEstateAgent",
    name: dealer.business_name,
    url: `/site/${slug}`,
    ...(ctx.phone ? { telephone: ctx.phone } : {}),
    ...(ctx.email ? { email: ctx.email } : {}),
    ...(dealer.logo_url ? { logo: dealer.logo_url } : {}),
    ...(dealer.business_address ? { address: dealer.business_address } : {}),
    ...(dealer.city ? { areaServed: dealer.city } : {}),
  };

  return (
    <div className="ms-site">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <MicrositeHome ctx={ctx} />
    </div>
  );
}
