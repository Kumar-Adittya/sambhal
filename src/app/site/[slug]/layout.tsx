import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { fraunces } from "@/components/microsite/fonts";
import { MicrositeSiteFooter } from "@/components/microsite/site-footer";
import { WhatsAppFab } from "@/components/microsite/whatsapp-fab";
import { dealerPhone } from "@/components/microsite/dealer-contact";
import { brandVars, readSiteConfig, resolvedFont, themeOf } from "@/components/microsite/site-model";
import { getPublicDealer } from "@/lib/queries";

export const dynamic = "force-dynamic";

/** Dealer favicon (uploaded in the microsite editor), when set. */
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const dealer = await getPublicDealer(slug);
  return dealer?.favicon_url ? { icons: { icon: dealer.favicon_url } } : {};
}

export default async function MicrositeLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const dealer = await getPublicDealer(slug);
  if (!dealer) notFound();

  const theme = themeOf(dealer.template_id).id;
  const config = readSiteConfig(dealer.sections as Record<string, unknown> | null);
  const font = resolvedFont(config, theme);
  const phone = dealerPhone(dealer);

  return (
    <div
      className={`microsite ${fraunces.variable} ms-theme-${theme} ms-font-${font} min-h-screen`}
      style={{ ...brandVars(dealer.primary_color, dealer.accent_color), "--accent": dealer.accent_color || "#B8893E" } as React.CSSProperties}
    >
      {children}
      <MicrositeSiteFooter />
      <WhatsAppFab phone={phone} businessName={dealer.business_name} />
    </div>
  );
}
