import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MicrositeSiteFooter } from "@/components/microsite/site-footer";
import { WhatsAppFab } from "@/components/microsite/whatsapp-fab";
import { dealerPhone } from "@/components/microsite/dealer-contact";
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

  const primary = dealer.primary_color || "#0F3D2E";
  const accent = dealer.accent_color || "#C45C26";
  const phone = dealerPhone(dealer);

  return (
    <div
      className="microsite min-h-screen"
      style={
        {
          "--ms-primary": primary,
          "--ms-accent": accent,
          "--ms-ink": "#17211c",
          "--brand": primary,
          "--primary": primary,
          "--primary-foreground": "#ffffff",
          "--ring": primary,
          "--accent": accent,
        } as React.CSSProperties
      }
    >
      {children}
      <MicrositeSiteFooter />
      <WhatsAppFab phone={phone} businessName={dealer.business_name} />
    </div>
  );
}
