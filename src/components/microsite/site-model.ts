/**
 * Microsite model (presentation only).
 *
 * Themes, building-block sections, the site settings stored alongside section visibility, and
 * inventory helpers shared by the public site and the builder preview. Nothing in this file talks to
 * the database.
 *
 * Storage: the existing `microsite_settings.sections` jsonb keeps one boolean per section (as before)
 * plus a `__site` object with the extra builder settings (section order, heading style, focal point,
 * services, team, FAQs…). The PATCH /api/microsite route already stores `sections` as given, so no
 * schema or API change is needed.
 */
import type { Listing, PublicDealer } from "@/lib/types";
import { inrCompact } from "@/lib/ui-format";
import { formatInr } from "@/lib/utils";

/* ───────────────────────── themes ───────────────────────── */

/** Theme ids are the existing template ids, so live sites keep their look family and URLs. */
export type ThemeId = "luxury" | "marketplace" | "professional";

export type ThemeMeta = {
  id: ThemeId;
  name: string;
  tagline: string;
  bestFor: string;
  traits: string[];
  font: HeadingFont;
  cardShape: CardShape;
};

export const THEMES: ThemeMeta[] = [
  {
    id: "luxury",
    name: "Editorial Estate",
    tagline: "Image-led, spacious and calm",
    bestFor: "Luxury homes, new launches and curated collections",
    traits: ["Full-width photography", "Curated collections, few at a time", "Magazine-style about and projects"],
    font: "serif",
    cardShape: "portrait",
  },
  {
    id: "marketplace",
    name: "Property Exchange",
    tagline: "Search-first and built for lots of listings",
    bestFor: "Agencies with many homes, rentals and commercial spaces",
    traits: ["Search and filters up front", "Category tiles with live counts", "Compact cards with key facts"],
    font: "sans",
    cardShape: "landscape",
  },
  {
    id: "professional",
    name: "Local Property Partner",
    tagline: "Warm, personal and service-led",
    bestFor: "Local agents known for their area and their service",
    traits: ["You and your team up front", "Areas you know, with your notes", "Services, reviews and easy contact"],
    font: "serif",
    cardShape: "landscape",
  },
];

export function themeOf(id: string | null | undefined): ThemeMeta {
  return THEMES.find((t) => t.id === id) || THEMES[0];
}

export type HeadingFont = "serif" | "sans";
export const HEADING_FONTS: { id: HeadingFont; label: string; hint: string }[] = [
  { id: "serif", label: "Classic", hint: "Fraunces serif headings, Geist text" },
  { id: "sans", label: "Modern", hint: "Geist headings and text" },
];

export type CardShape = "landscape" | "portrait" | "square";
export const CARD_SHAPES: { id: CardShape; label: string; ratio: string }[] = [
  { id: "landscape", label: "Landscape", ratio: "aspect-[4/3]" },
  { id: "portrait", label: "Portrait", ratio: "aspect-[4/5]" },
  { id: "square", label: "Square", ratio: "aspect-square" },
];

/* ───────────────────────── sections ───────────────────────── */

export type SectionKey =
  | "hero"
  | "search"
  | "categories"
  | "featured"
  | "latest"
  | "all"
  | "localities"
  | "projects"
  | "about"
  | "team"
  | "services"
  | "why"
  | "testimonials"
  | "insights"
  | "faq"
  | "contact"
  | "maps";

export const SECTION_KEYS: SectionKey[] = [
  "hero",
  "search",
  "categories",
  "featured",
  "latest",
  "all",
  "localities",
  "projects",
  "about",
  "team",
  "services",
  "why",
  "testimonials",
  "insights",
  "faq",
  "contact",
  "maps",
];

export type SectionGroup = "theme" | "brand" | "images" | "content" | "inventory" | "contact" | "sections";

export const SECTION_META: Record<SectionKey, { label: string; help: string; editIn: SectionGroup }> = {
  hero: { label: "Hero", help: "Headline, photo and main action", editIn: "content" },
  search: { label: "Property search", help: "Search box with filters from your inventory", editIn: "inventory" },
  categories: { label: "Browse by category", help: "Sale, rent, commercial and property types with counts", editIn: "inventory" },
  featured: { label: "Featured properties", help: "Properties you marked Featured", editIn: "inventory" },
  latest: { label: "Latest properties", help: "Your newest listings", editIn: "inventory" },
  all: { label: "All properties", help: "Every listing with quick filters", editIn: "inventory" },
  localities: { label: "Localities", help: "Areas you have listings in", editIn: "content" },
  projects: { label: "Projects", help: "Projects your listings belong to", editIn: "inventory" },
  about: { label: "About", help: "Your story and profile photo", editIn: "content" },
  team: { label: "Team", help: "People buyers will speak to", editIn: "content" },
  services: { label: "Services", help: "What you help clients with", editIn: "content" },
  why: { label: "Why choose us", help: "Your reasons to work with you", editIn: "content" },
  testimonials: { label: "Testimonials", help: "Words from real clients", editIn: "content" },
  insights: { label: "Guides and notes", help: "Short articles you write", editIn: "content" },
  faq: { label: "FAQs", help: "Answers to common questions", editIn: "content" },
  contact: { label: "Contact", help: "Enquiry form, phone, WhatsApp and email", editIn: "contact" },
  maps: { label: "Office and map", help: "Office address with a map link", editIn: "contact" },
};

/** Each theme composes the page differently. Unlisted sections are appended at the end. */
export const THEME_ORDER: Record<ThemeId, SectionKey[]> = {
  luxury: [
    "hero",
    "featured",
    "categories",
    "projects",
    "about",
    "localities",
    "latest",
    "testimonials",
    "team",
    "insights",
    "why",
    "services",
    "faq",
    "contact",
    "maps",
    "search",
    "all",
  ],
  marketplace: [
    "hero",
    "search",
    "categories",
    "featured",
    "all",
    "localities",
    "projects",
    "latest",
    "services",
    "why",
    "about",
    "team",
    "testimonials",
    "insights",
    "faq",
    "contact",
    "maps",
  ],
  professional: [
    "hero",
    "about",
    "services",
    "featured",
    "localities",
    "all",
    "why",
    "team",
    "testimonials",
    "projects",
    "latest",
    "insights",
    "faq",
    "contact",
    "maps",
    "search",
    "categories",
  ],
};

/** Sections switched on by default for a theme when the site has never set them. */
const THEME_DEFAULT_ON: Record<ThemeId, SectionKey[]> = {
  luxury: ["hero", "featured", "categories", "projects", "about", "localities", "testimonials", "team", "insights", "why", "faq", "contact", "maps"],
  marketplace: ["hero", "search", "categories", "featured", "all", "localities", "projects", "services", "why", "about", "testimonials", "faq", "contact", "maps"],
  professional: ["hero", "about", "services", "featured", "localities", "all", "why", "team", "testimonials", "insights", "faq", "contact", "maps"],
};

/* ───────────────────────── stored site settings ───────────────────────── */

export type TextItem = { title: string; body: string };
export type TeamMemberCard = { name: string; role: string; phone: string; photo: string };
export type FaqItem = { q: string; a: string };
export type SocialLinks = { instagram: string; facebook: string; youtube: string; linkedin: string; x: string };

export type SiteConfig = {
  v: 1;
  /** Section order per theme, so switching themes keeps each theme's composition. */
  orders: Partial<Record<ThemeId, SectionKey[]>>;
  font: HeadingFont | "";
  card_shape: CardShape | "";
  hero_focus: { x: number; y: number };
  hero_eyebrow: string;
  share_image: string;
  established: string;
  listing_limit: number;
  services: TextItem[];
  team: TeamMemberCard[];
  faqs: FaqItem[];
  insights: TextItem[];
  locality_notes: Record<string, string>;
  office_hours: string;
  rera: string;
  privacy_url: string;
  social: SocialLinks;
};

export const EMPTY_SOCIAL: SocialLinks = { instagram: "", facebook: "", youtube: "", linkedin: "", x: "" };

export function defaultSiteConfig(): SiteConfig {
  return {
    v: 1,
    orders: {},
    font: "",
    card_shape: "",
    hero_focus: { x: 50, y: 50 },
    hero_eyebrow: "",
    share_image: "",
    established: "",
    listing_limit: 6,
    services: [],
    team: [],
    faqs: [],
    insights: [],
    locality_notes: {},
    office_hours: "",
    rera: "",
    privacy_url: "",
    social: { ...EMPTY_SOCIAL },
  };
}

type RawSections = Record<string, unknown> | null | undefined;

const str = (v: unknown) => (typeof v === "string" ? v : "");
const arr = <T>(v: unknown, map: (x: Record<string, unknown>) => T): T[] =>
  Array.isArray(v) ? v.filter((x) => x && typeof x === "object").map((x) => map(x as Record<string, unknown>)) : [];

export function readSiteConfig(sections: RawSections): SiteConfig {
  const base = defaultSiteConfig();
  const raw = sections && typeof sections.__site === "object" && sections.__site ? (sections.__site as Record<string, unknown>) : null;
  if (!raw) return base;
  const focus = (raw.hero_focus || {}) as Record<string, unknown>;
  const social = (raw.social || {}) as Record<string, unknown>;
  const orders = (raw.orders || {}) as Record<string, unknown>;
  const cleanOrder = (v: unknown) =>
    Array.isArray(v) ? (v.filter((k) => SECTION_KEYS.includes(k as SectionKey)) as SectionKey[]) : undefined;
  const notes = (raw.locality_notes || {}) as Record<string, unknown>;
  return {
    v: 1,
    orders: {
      luxury: cleanOrder(orders.luxury),
      marketplace: cleanOrder(orders.marketplace),
      professional: cleanOrder(orders.professional),
    },
    font: raw.font === "serif" || raw.font === "sans" ? raw.font : "",
    card_shape: ["landscape", "portrait", "square"].includes(String(raw.card_shape)) ? (raw.card_shape as CardShape) : "",
    hero_focus: {
      x: clamp(Number(focus.x ?? 50), 0, 100),
      y: clamp(Number(focus.y ?? 50), 0, 100),
    },
    hero_eyebrow: str(raw.hero_eyebrow),
    share_image: str(raw.share_image),
    established: str(raw.established),
    listing_limit: [3, 6, 9, 12].includes(Number(raw.listing_limit)) ? Number(raw.listing_limit) : 6,
    services: arr(raw.services, (x) => ({ title: str(x.title), body: str(x.body) })),
    team: arr(raw.team, (x) => ({ name: str(x.name), role: str(x.role), phone: str(x.phone), photo: str(x.photo) })),
    faqs: arr(raw.faqs, (x) => ({ q: str(x.q), a: str(x.a) })),
    insights: arr(raw.insights, (x) => ({ title: str(x.title), body: str(x.body) })),
    locality_notes: Object.fromEntries(
      Object.entries(notes).filter(([, v]) => typeof v === "string" && v.trim()) as [string, string][],
    ),
    office_hours: str(raw.office_hours),
    rera: str(raw.rera),
    privacy_url: str(raw.privacy_url),
    social: {
      instagram: str(social.instagram),
      facebook: str(social.facebook),
      youtube: str(social.youtube),
      linkedin: str(social.linkedin),
      x: str(social.x),
    },
  };
}

/** Trim and drop empty rows before saving, so the public site never shows half-filled items. */
export function cleanSiteConfig(c: SiteConfig): SiteConfig {
  const t = (s: string) => s.trim();
  return {
    ...c,
    hero_eyebrow: t(c.hero_eyebrow),
    share_image: t(c.share_image),
    established: t(c.established),
    office_hours: t(c.office_hours),
    rera: t(c.rera),
    privacy_url: t(c.privacy_url),
    services: c.services.map((s) => ({ title: t(s.title), body: t(s.body) })).filter((s) => s.title),
    team: c.team
      .map((m) => ({ name: t(m.name), role: t(m.role), phone: t(m.phone), photo: t(m.photo) }))
      .filter((m) => m.name),
    faqs: c.faqs.map((f) => ({ q: t(f.q), a: t(f.a) })).filter((f) => f.q && f.a),
    insights: c.insights.map((s) => ({ title: t(s.title), body: t(s.body) })).filter((s) => s.title && s.body),
    locality_notes: Object.fromEntries(
      Object.entries(c.locality_notes)
        .map(([k, v]) => [k, t(v)] as const)
        .filter(([, v]) => v),
    ),
    social: Object.fromEntries(Object.entries(c.social).map(([k, v]) => [k, t(v)])) as SocialLinks,
  };
}

export function resolvedFont(c: SiteConfig, theme: ThemeId): HeadingFont {
  return c.font || themeOf(theme).font;
}

export function resolvedCardShape(c: SiteConfig, theme: ThemeId): CardShape {
  return c.card_shape || themeOf(theme).cardShape;
}

export function sectionOrder(c: SiteConfig, theme: ThemeId): SectionKey[] {
  const saved = c.orders[theme] || [];
  const base = THEME_ORDER[theme];
  return [...saved.filter((k) => base.includes(k)), ...base.filter((k) => !saved.includes(k))];
}

/** Visibility the agent chose; falls back to the theme default for sections never set. */
export function isSectionOn(sections: RawSections, key: SectionKey, theme: ThemeId): boolean {
  const v = sections?.[key];
  const configured = Boolean(sections && typeof sections.__site === "object" && sections.__site);
  // Sites saved by the new builder store every choice explicitly.
  if (configured && typeof v === "boolean") return v;
  // Older sites only had on/off switches (which the old templates mostly ignored): start from the
  // theme's composition and keep anything the agent had explicitly switched off.
  return THEME_DEFAULT_ON[theme].includes(key) && v !== false;
}

/* ───────────────────────── listing helpers ───────────────────────── */

export type Purpose = "sale" | "rent";
export type Kind = "residential" | "commercial";

export function purposeOf(listingType: string | null | undefined): Purpose {
  return listingType === "rent" || listingType === "lease" ? "rent" : "sale";
}

export function kindOf(l: Pick<Listing, "category" | "property_type">): Kind {
  if (l.category === "commercial" || l.category === "industrial") return "commercial";
  return "residential";
}

export function purposeLabel(l: Pick<Listing, "listing_type" | "category">) {
  if (purposeOf(l.listing_type) === "sale") return "For sale";
  return l.listing_type === "lease" || l.category !== "residential" ? "For lease" : "For rent";
}

export function titleCase(value: string | null | undefined) {
  const text = String(value ?? "").replace(/[_-]+/g, " ").trim();
  if (!text) return "";
  return text.charAt(0).toUpperCase() + text.slice(1);
}

const AVAILABILITY: Record<string, string> = {
  ready_to_move: "Ready to move",
  under_construction: "Under construction",
  available: "Available now",
};

export function availabilityLabel(v: string | null | undefined) {
  return v ? AVAILABILITY[v] || titleCase(v) : "";
}

export function hasPrice(l: Pick<Listing, "price">) {
  return Number(l.price) > 0;
}

/** "₹2.95 Cr", "₹78,000 / month", or "Price on request" when no price was entered. */
export function priceLabel(l: Pick<Listing, "price" | "listing_type">, mode: "compact" | "full" = "compact") {
  if (!hasPrice(l)) return "Price on request";
  const n = Number(l.price);
  const value = mode === "full" ? formatInr(n) : inrCompact(n);
  return purposeOf(l.listing_type) === "rent" ? `${value} / month` : value;
}

export function num(value: number | string | null | undefined) {
  if (value == null || value === "") return null;
  const n = Number(value);
  if (Number.isNaN(n)) return String(value);
  return new Intl.NumberFormat("en-IN", { maximumFractionDigits: 1 }).format(n);
}

export function unitLabel(unit: string | null | undefined) {
  const u = String(unit || "sqft").toLowerCase();
  if (u === "sqft" || u === "sq ft") return "sq ft";
  if (u === "sqyd" || u === "sq yd") return "sq yd";
  if (u === "sqm") return "sq m";
  return u;
}

export function areaLabel(l: Pick<Listing, "area" | "area_unit">) {
  const v = num(l.area);
  return v ? `${v} ${unitLabel(l.area_unit)}` : null;
}

export function floorLabel(l: Pick<Listing, "floor_no" | "total_floors">) {
  if (!l.floor_no) return null;
  const f = l.floor_no === "G" || l.floor_no === "0" ? "Ground" : l.floor_no;
  return l.total_floors ? `Floor ${f} of ${l.total_floors}` : `Floor ${f}`;
}

const isPlot = (l: Pick<Listing, "property_type">) => /plot|land/i.test(l.property_type || "");

/** The 2–4 facts a card should show, only the ones this listing actually has. */
export function cardFacts(l: Listing): string[] {
  const facts: (string | null)[] = [];
  if (isPlot(l)) {
    facts.push(areaLabel(l));
  } else if (kindOf(l) === "commercial") {
    facts.push(areaLabel(l), l.furnishing ? titleCase(l.furnishing) : null, floorLabel(l));
  } else {
    facts.push(
      l.bhk != null ? `${num(l.bhk)} BHK` : null,
      l.bathrooms != null ? `${num(l.bathrooms)} ${Number(l.bathrooms) === 1 ? "bath" : "baths"}` : null,
      areaLabel(l),
    );
  }
  return facts.filter(Boolean) as string[];
}

export function coverOf(l: Pick<Listing, "images">) {
  return (Array.isArray(l.images) ? l.images.find((u) => u && u.trim()) : null) || null;
}

/** "Sector 65, Golf Course Extension Road" → "Sector 65" for compact labels. */
export function shortLocality(locality: string) {
  return locality.split(",")[0].trim();
}

/* ───────────────────────── inventory summary ───────────────────────── */

export type CategoryTile = { key: string; label: string; count: number; href: string; cover: string | null };
export type LocalityTile = { name: string; count: number; cover: string | null; note: string };
export type ProjectTile = {
  id: string;
  name: string;
  locality: string | null;
  status: string;
  description: string | null;
  cover: string | null;
  count: number;
  priceMin: number | null;
  priceMax: number | null;
};

export type InventorySummary = {
  total: number;
  sale: number;
  rent: number;
  residential: number;
  commercial: number;
  featured: Listing[];
  latest: Listing[];
  purposeTiles: CategoryTile[];
  typeTiles: CategoryTile[];
  localities: LocalityTile[];
  projects: ProjectTile[];
  /** Filter options that the inventory actually supports. */
  filters: {
    purposes: { value: string; label: string; count: number }[];
    categories: { value: string; label: string; count: number }[];
    types: { value: string; label: string; count: number }[];
    localities: { value: string; label: string; count: number }[];
    bhk: { value: string; label: string; count: number }[];
    furnishing: { value: string; label: string; count: number }[];
    availability: { value: string; label: string; count: number }[];
    budgets: { sale: { value: string; label: string }[]; rent: { value: string; label: string }[] };
  };
};

export type ProjectInput = {
  id: string;
  name: string;
  locality: string | null;
  status: string;
  description: string | null;
  gallery: string[] | null;
  price_min: number | null;
  price_max: number | null;
};

function countBy<T>(items: T[], key: (t: T) => string | null | undefined) {
  const m = new Map<string, number>();
  for (const i of items) {
    const k = key(i);
    if (!k) continue;
    m.set(k, (m.get(k) || 0) + 1);
  }
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
}

const SALE_BANDS = [5e6, 1e7, 2e7, 3e7, 5e7, 1e8];
const RENT_BANDS = [25000, 50000, 100000, 200000, 500000];

function budgetOptions(prices: number[], bands: number[]) {
  if (prices.length < 2) return [];
  const max = Math.max(...prices);
  const min = Math.min(...prices);
  return bands
    .filter((b) => b > min && b < max * 1.5)
    .map((b) => ({ value: String(b), label: `Up to ${inrCompact(b)}` }));
}

export function summarizeInventory(
  listings: Listing[],
  projects: ProjectInput[] = [],
  localityNotes: Record<string, string> = {},
): InventorySummary {
  const sale = listings.filter((l) => purposeOf(l.listing_type) === "sale");
  const rent = listings.filter((l) => purposeOf(l.listing_type) === "rent");
  const residential = listings.filter((l) => kindOf(l) === "residential");
  const commercial = listings.filter((l) => kindOf(l) === "commercial");

  const featured = listings.filter((l) => l.featured);
  const latest = [...listings].sort((a, b) => {
    const t = (x: Listing) => new Date((x as unknown as { created_at?: string | Date }).created_at || 0).getTime() || 0;
    return t(b) - t(a);
  });

  const cover = (items: Listing[]) => items.map(coverOf).find(Boolean) || null;
  const purposeTiles: CategoryTile[] = [
    { key: "sale-res", label: "Homes for sale", items: residential.filter((l) => purposeOf(l.listing_type) === "sale"), href: "listing_type=buy&category=residential" },
    { key: "rent-res", label: "Homes for rent", items: residential.filter((l) => purposeOf(l.listing_type) === "rent"), href: "listing_type=rent&category=residential" },
    { key: "commercial", label: "Commercial", items: commercial, href: "category=commercial" },
  ]
    .filter((t) => t.items.length > 0)
    .map((t) => ({ key: t.key, label: t.label, count: t.items.length, href: t.href, cover: cover(t.items) }));

  const typeTiles = countBy(listings, (l) => titleCase(l.property_type)).map(([label, count]) => ({
    key: label,
    label,
    count,
    href: `property_type=${encodeURIComponent(label)}`,
    cover: cover(listings.filter((l) => titleCase(l.property_type) === label)),
  }));

  const localities = countBy(listings, (l) => l.locality?.trim()).map(([name, count]) => ({
    name,
    count,
    cover: cover(listings.filter((l) => l.locality?.trim() === name)),
    note: localityNotes[name] || "",
  }));

  const projectTiles: ProjectTile[] = projects
    .map((p) => {
      const items = listings.filter((l) => l.project_id === p.id);
      return {
        id: p.id,
        name: p.name,
        locality: p.locality,
        status: p.status,
        description: p.description,
        cover: (p.gallery || []).find(Boolean) || cover(items),
        count: items.length,
        priceMin: p.price_min != null && Number(p.price_min) > 0 ? Number(p.price_min) : null,
        priceMax: p.price_max != null && Number(p.price_max) > 0 ? Number(p.price_max) : null,
      };
    })
    // A project only shows when it has at least one live listing on this site.
    .filter((p) => p.count > 0);

  const opt = (entries: [string, number][], label: (v: string) => string = (v) => v) =>
    entries.map(([value, count]) => ({ value, label: label(value), count }));

  const purposes: { value: string; label: string; count: number }[] = [];
  if (sale.length) purposes.push({ value: "buy", label: "Buy", count: sale.length });
  if (rent.filter((l) => l.listing_type === "rent").length)
    purposes.push({ value: "rent", label: "Rent", count: rent.filter((l) => l.listing_type === "rent").length });
  if (rent.filter((l) => l.listing_type === "lease").length)
    purposes.push({ value: "lease", label: "Lease", count: rent.filter((l) => l.listing_type === "lease").length });

  return {
    total: listings.length,
    sale: sale.length,
    rent: rent.length,
    residential: residential.length,
    commercial: commercial.length,
    featured,
    latest,
    purposeTiles,
    typeTiles,
    localities,
    projects: projectTiles,
    filters: {
      purposes,
      categories: opt(countBy(listings, (l) => l.category), titleCase),
      types: opt(countBy(listings, (l) => titleCase(l.property_type))),
      localities: opt(countBy(listings, (l) => l.locality?.trim())),
      bhk: opt(
        countBy(residential, (l) => (l.bhk != null ? String(Number(l.bhk)) : null)).sort((a, b) => Number(a[0]) - Number(b[0])),
        (v) => `${v} BHK`,
      ),
      furnishing: opt(countBy(listings, (l) => l.furnishing?.trim()), titleCase),
      availability: opt(countBy(listings, (l) => l.availability), availabilityLabel),
      budgets: {
        sale: budgetOptions(sale.filter(hasPrice).map((l) => Number(l.price)), SALE_BANDS),
        rent: budgetOptions(rent.filter(hasPrice).map((l) => Number(l.price)), RENT_BANDS),
      },
    },
  };
}

/* ───────────────────────── availability of sections ───────────────────────── */

export type SectionState = { on: boolean; ready: boolean; reason: string | null };

/** Why a switched-on section would still not appear. `null` means it has what it needs. */
export function sectionBlocker(
  key: SectionKey,
  dealer: Pick<PublicDealer, "about_text" | "description" | "why_choose_us" | "testimonials" | "business_address" | "maps_url">,
  config: SiteConfig,
  inv: InventorySummary,
  whyItems: number,
): string | null {
  switch (key) {
    case "search":
    case "all":
      return inv.total ? null : "No published properties yet";
    case "latest":
      return inv.total ? null : "No published properties yet";
    case "categories":
      return inv.purposeTiles.length + inv.typeTiles.length > 1 ? null : "Needs listings in more than one category";
    case "featured":
      return inv.featured.length ? null : "No properties are marked Featured";
    case "localities":
      return inv.localities.length >= 2 ? null : "Needs listings in at least two localities";
    case "projects":
      return inv.projects.length ? null : "No listings are linked to a project";
    case "about":
      return (dealer.about_text || dealer.description || "").trim() ? null : "Add your about text";
    case "team":
      return config.team.some((m) => m.name.trim()) ? null : "Add at least one team member";
    case "services":
      return config.services.some((s) => s.title.trim()) ? null : "Add at least one service";
    case "why":
      return whyItems > 0 ? null : "Add at least one reason";
    case "testimonials":
      return (dealer.testimonials || []).some((t) => t.name && t.text) ? null : "Add a testimonial from a real client";
    case "insights":
      return config.insights.some((s) => s.title.trim() && s.body.trim()) ? null : "Write at least one guide or note";
    case "faq":
      return config.faqs.some((f) => f.q.trim() && f.a.trim()) ? null : "Add at least one question and answer";
    case "maps":
      return dealer.business_address || dealer.maps_url ? null : "Add your office address in Settings";
    default:
      return null;
  }
}

/* ───────────────────────── colour safety ───────────────────────── */

function hexToRgb(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  let h = m[1];
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

function luminance([r, g, b]: [number, number, number]) {
  const ch = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
}

export function contrastRatio(a: string, b: string) {
  const ra = hexToRgb(a);
  const rb = hexToRgb(b);
  if (!ra || !rb) return 21;
  const la = luminance(ra);
  const lb = luminance(rb);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

export function isHexColor(v: string) {
  return Boolean(hexToRgb(v));
}

export const DEFAULT_PRIMARY = "#1F3A5F";
export const DEFAULT_ACCENT = "#B8893E";

/**
 * Brand colours as CSS variables, with safe text colours:
 * - text on a primary button is white or near-black, whichever reads better;
 * - when a colour is too light to be readable as text on white, a darker mix is used for text.
 */
export function brandVars(primaryRaw: string | null | undefined, accentRaw: string | null | undefined) {
  const primary = isHexColor(primaryRaw || "") ? (primaryRaw as string) : DEFAULT_PRIMARY;
  const accent = isHexColor(accentRaw || "") ? (accentRaw as string) : DEFAULT_ACCENT;
  const onPrimary = contrastRatio(primary, "#ffffff") >= 4.5 ? "#ffffff" : "#111111";
  const primaryText =
    contrastRatio(primary, "#ffffff") >= 4.5 ? primary : `color-mix(in srgb, ${primary} 45%, #111111)`;
  const accentText = contrastRatio(accent, "#ffffff") >= 4.5 ? accent : `color-mix(in srgb, ${accent} 50%, #111111)`;
  return {
    "--ms-primary": primary,
    "--ms-accent": accent,
    "--ms-on-primary": onPrimary,
    "--ms-primary-text": primaryText,
    "--ms-accent-text": accentText,
    "--brand": primary,
    "--primary": primary,
    "--primary-foreground": onPrimary,
    "--ring": primary,
  } as Record<string, string>;
}

export function clamp(n: number, min: number, max: number) {
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : (min + max) / 2;
}

/** Public phone shown as "+91 00000 71000". */
export function displayPhone(raw: string | null | undefined) {
  const digits = String(raw ?? "").replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) return `+91 ${digits.slice(2, 7)} ${digits.slice(7)}`;
  if (digits.length === 10) return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
  return raw?.trim() || "";
}

export function telHref(raw: string | null | undefined) {
  const digits = String(raw ?? "").replace(/\D/g, "");
  if (!digits) return "";
  return `tel:+${digits.length === 10 ? `91${digits}` : digits}`;
}
