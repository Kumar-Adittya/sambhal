import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Toaster } from "sonner";
import { AuthSessionSync } from "@/components/auth/session-sync";
import { themeInitScript } from "@/components/portal/theme-toggle";
import { SITE_URL } from "@/components/marketing/site-config";

const geist = Geist({ subsets: ["latin"], variable: "--font-geist", display: "swap" });
const geistMono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "Sambhaal — Property Dealer Operating System",
  description:
    "Microsites, inventory, WhatsApp CRM, site visits, quotations, and automations for property dealers.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${geist.variable} ${geistMono.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="antialiased">
        {children}
        <AuthSessionSync />
        <Toaster richColors position="top-right" />
      </body>
    </html>
  );
}
