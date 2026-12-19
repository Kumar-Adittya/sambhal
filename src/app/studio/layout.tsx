import type { Metadata } from "next";
import { Instrument_Sans, Instrument_Serif } from "next/font/google";
import "@/app/(marketing)/marketing.css";
import "./studio.css";

// Fonts are downloaded at build time and served from this app.
const serif = Instrument_Serif({
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
  variable: "--font-instrument-serif",
  display: "swap",
});

const sans = Instrument_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-instrument-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Sambhaal Studio",
  description:
    "3D towers, films and ad campaigns for luxury homes in India and Dubai, with every lead followed up in the Sambhaal CRM.",
  // PIN-protected preview: keep it out of search results for now.
  robots: { index: false, follow: false },
};

export default function StudioLayout({ children }: { children: React.ReactNode }) {
  return <div className={`st ${serif.variable} ${sans.variable}`}>{children}</div>;
}
