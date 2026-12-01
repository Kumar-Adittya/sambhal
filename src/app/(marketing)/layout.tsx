import { IBM_Plex_Sans, Newsreader } from "next/font/google";
import "./marketing.css";

// Fonts are downloaded at build time and served from this app, so the page
// makes no runtime requests to a font service.
const newsreader = Newsreader({
  subsets: ["latin"],
  style: ["normal", "italic"],
  axes: ["opsz"],
  variable: "--font-newsreader",
  display: "swap",
});

const plex = IBM_Plex_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-plex",
  display: "swap",
});

export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return <div className={`mk ${newsreader.variable} ${plex.variable}`}>{children}</div>;
}
