import type { Listing, PublicDealer } from "@/lib/types";
import { parseWhyChooseUs, type WhyChooseContent } from "@/lib/microsite/why-choose-us";
import {
  coverOf,
  isSectionOn,
  readSiteConfig,
  resolvedCardShape,
  sectionBlocker,
  sectionOrder,
  summarizeInventory,
  themeOf,
  type CardShape,
  type InventorySummary,
  type ProjectInput,
  type SectionKey,
  type SiteConfig,
  type ThemeId,
} from "../site-model";
import type { SearchFacet } from "./hero-search";

export type SiteCtx = {
  dealer: PublicDealer;
  listings: Listing[];
  inv: InventorySummary;
  config: SiteConfig;
  theme: ThemeId;
  shape: CardShape;
  base: string;
  /** Number used for WhatsApp; and the one shown for calls. */
  whatsapp: string;
  phone: string;
  email: string;
  why: WhyChooseContent;
  /** Sections that will actually render, in order. */
  visible: SectionKey[];
  facets: SearchFacet[];
  heroImage: string | null;
  heroImages: string[];
  about: string;
};

export function buildSiteCtx(dealer: PublicDealer, listings: Listing[], projects: ProjectInput[] = []): SiteCtx {
  const theme = themeOf(dealer.template_id).id;
  const sections = dealer.sections as Record<string, unknown> | null;
  const config = readSiteConfig(sections);
  const inv = summarizeInventory(listings, projects, config.locality_notes);
  const why = parseWhyChooseUs(dealer.why_choose_us);
  const whyItems = why.items.filter((i) => i.title.trim()).length;
  const visible = sectionOrder(config, theme).filter(
    (key) => isSectionOn(sections, key, theme) && !sectionBlocker(key, dealer, config, inv, whyItems),
  );
  const banners = (dealer.banner_images || []).filter((u) => u && u.trim());
  const heroImages = banners.length ? banners : listings.map(coverOf).filter((u): u is string => Boolean(u)).slice(0, 3);
  return {
    dealer,
    listings,
    inv,
    config,
    theme,
    shape: resolvedCardShape(config, theme),
    base: `/site/${dealer.slug}`,
    whatsapp: dealer.contact_whatsapp || dealer.whatsapp_number || dealer.contact_phone || dealer.mobile || "",
    phone: dealer.contact_phone || dealer.mobile || "",
    email: dealer.contact_email || dealer.email || "",
    why: { ...why, items: why.items.filter((i) => i.title.trim()) },
    visible,
    facets: listings.map((l) => ({
      p: l.listing_type,
      c: l.category === "industrial" ? "commercial" : l.category,
      t: (l.property_type || "").replace(/[_-]+/g, " ").replace(/^./, (c) => c.toUpperCase()),
      loc: l.locality?.trim() || "",
      bhk: l.bhk != null ? Number(l.bhk) : null,
      price: Number(l.price) || 0,
    })),
    heroImage: heroImages[0] || null,
    heroImages,
    about: (dealer.about_text || dealer.description || "").trim(),
  };
}

export const NAV_LABEL: Partial<Record<SectionKey, string>> = {
  featured: "Featured",
  all: "Properties",
  latest: "New listings",
  projects: "Projects",
  localities: "Areas",
  about: "About",
  services: "Services",
  team: "Team",
  insights: "Guides",
  contact: "Contact",
};

/** Header links: the first few visible sections that make sense as destinations. */
export function navItems(ctx: SiteCtx, prefer: SectionKey[]) {
  return prefer.filter((k) => ctx.visible.includes(k)).map((k) => ({ href: `${ctx.base}#${k}`, label: NAV_LABEL[k] || k }));
}
