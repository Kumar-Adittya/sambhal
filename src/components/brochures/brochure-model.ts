/**
 * Brochure data model (presentation only).
 *
 * A brochure = a live property record + the agent's brochure details.
 * - Fields marked `source: "property"` are prefilled from the property record. The brochure stores
 *   only the values the agent changed, so later fixes to the property still flow into the brochure.
 * - Fields marked `source: "brochure"` exist only on the brochure (charges, deposit, captions…).
 * Nothing in this file talks to the database; the form and the public page both use it.
 */
import { formatInr } from "@/lib/utils";
import { inrCompact } from "@/lib/ui-format";

export type Kind = "residential" | "commercial";
export type Purpose = "sale" | "rent";

export type BrochurePhoto = { url: string; caption: string };
export type BrochureCharge = { label: string; amount: string };

/** Everything the brochure can hold. Strings keep inputs simple; formatting happens on render. */
export type BrochureValues = {
  title: string;
  tagline: string;
  address: string;
  locality: string;
  city: string;
  state: string;
  pincode: string;
  map_url: string;
  landmark: string;

  price: string;
  price_basis: string;
  negotiable: string; // "yes" | "no"
  maintenance: string;
  maintenance_basis: string;
  deposit: string;
  lock_in: string;
  escalation: string;
  tenant_pref: string;
  gst: string;
  govt_charges: string;
  brokerage: string;
  charges: BrochureCharge[];
  possession: string;
  possession_date: string;

  bhk: string;
  bathrooms: string;
  balconies: string;
  carpet_area: string;
  builtup_area: string;
  super_area: string;
  area_unit: string;
  furnishing: string;
  floor_no: string;
  total_floors: string;
  facing: string;
  parking: string;
  age: string;
  view: string;
  society: string;
  tower: string;

  asset_type: string;
  frontage: string;
  ceiling_height: string;
  access: string;
  power_load: string;
  power_backup: string;
  fitout: string;
  suitable_uses: string[];
  zoning: string;

  overview: string;
  highlights: string[];
  amenities: string[];
  photos: BrochurePhoto[];

  contact_name: string;
  contact_phone: string;
  contact_whatsapp: string;
  contact_email: string;
  office: string;
  show_website: string; // "yes" | "no"
  cta: string;
  terms_standard: string; // "yes" | "no"
  terms_custom: string;

  hidden: string[];
};

export type BrochureDetails = Partial<BrochureValues>;

export type BrochureListing = {
  id: string;
  property_code: string;
  title: string;
  property_type: string;
  listing_type: string;
  category: string;
  city: string;
  locality: string;
  address: string | null;
  state?: string | null;
  pincode?: string | null;
  lat?: number | string | null;
  lng?: number | string | null;
  price: number | string;
  negotiable: boolean;
  bhk: number | string | null;
  bathrooms: number | string | null;
  area: number | string | null;
  area_unit: string | null;
  carpet_area: number | string | null;
  builtup_area: number | string | null;
  furnishing: string | null;
  floor_no: string | null;
  total_floors: number | string | null;
  amenities: string[] | null;
  description: string | null;
  images: string[] | null;
  availability: string;
  project_name?: string | null;
};

export type BrochureDealer = {
  business_name: string;
  owner_name: string;
  phone: string;
  whatsapp: string;
  email: string;
  office: string;
  maps_url?: string | null;
  logo_url?: string | null;
  website?: string | null;
  city?: string | null;
};

/* ───────────────────────── classification ───────────────────────── */

export function kindOf(category: string | null | undefined, propertyType?: string | null): Kind {
  if (category === "commercial" || category === "industrial") return "commercial";
  if (!category && /office|shop|showroom|warehouse|retail|industrial/i.test(propertyType || "")) return "commercial";
  return "residential";
}

export function purposeOf(listingType: string | null | undefined): Purpose {
  return listingType === "rent" || listingType === "lease" ? "rent" : "sale";
}

export function purposeLabel(kind: Kind, purpose: Purpose, listingType?: string) {
  if (purpose === "sale") return "For sale";
  return listingType === "lease" || kind === "commercial" ? "For lease" : "For rent";
}

/* ───────────────────────── options ───────────────────────── */

export const PRICE_BASIS: Record<Purpose, { value: string; label: string; doc: string }[]> = {
  sale: [
    { value: "total", label: "Total price", doc: "Total price" },
    { value: "starting", label: "Starting price", doc: "Starting price" },
    { value: "all_inclusive", label: "All-inclusive price", doc: "All-inclusive price" },
  ],
  rent: [
    { value: "per_month", label: "Rent per month", doc: "per month" },
    { value: "per_sqft_month", label: "Rent per sq ft per month", doc: "per sq ft per month" },
  ],
};

export const MAINTENANCE_BASIS = [
  { value: "per_month", label: "per month" },
  { value: "per_sqft_month", label: "per sq ft per month" },
  { value: "included", label: "Included in rent" },
];

export const GST_OPTIONS = [
  { value: "", label: "Don't mention" },
  { value: "extra", label: "GST extra, as applicable" },
  { value: "included", label: "Price includes GST" },
  { value: "na", label: "GST not applicable" },
];

export const GOVT_OPTIONS = [
  { value: "", label: "Don't mention" },
  { value: "extra", label: "Stamp duty and registration extra, at state rates" },
  { value: "included", label: "Price includes stamp duty and registration" },
];

export const POSSESSION_OPTIONS = [
  { value: "", label: "Not set" },
  { value: "ready", label: "Ready to move" },
  { value: "under_construction", label: "Under construction" },
  { value: "available_from", label: "Available from a date" },
];

export const FACING = ["North", "North-East", "East", "South-East", "South", "South-West", "West", "North-West"];
export const FURNISHING = ["Unfurnished", "Semi-Furnished", "Fully Furnished"];
export const FITOUT = ["Bare shell", "Warm shell", "Semi-fitted", "Fully fitted", "Plug and play"];
export const POWER_BACKUP = ["Full backup", "Partial backup", "No backup"];
export const TENANT_PREF = ["Family", "Bachelors", "Company lease", "Anyone"];
export const ASSET_TYPES = ["Office", "Retail shop", "Showroom", "Warehouse", "Industrial", "Co-working", "Commercial land"];
export const SUITABLE_USES = ["Office", "Clinic", "Bank", "Restaurant / café", "Retail store", "Showroom", "Pharmacy", "Coaching / training", "Storage", "Light manufacturing"];
export const AREA_UNITS = [
  { value: "sqft", label: "sq ft" },
  { value: "sqyd", label: "sq yd (gaj)" },
  { value: "sqm", label: "sq m" },
  { value: "acre", label: "acre" },
];

export const CTA_OPTIONS: Record<Kind, string[]> = {
  residential: ["Book a site visit", "Call for details", "WhatsApp for price and visit"],
  commercial: ["Schedule a site visit", "Call to discuss terms", "WhatsApp for details"],
};

/** Standard terms, adapted from the approved quotation terms (src/lib/quotation.ts). */
export function standardTerms(business: string) {
  return `Details are shared by ${business} in good faith and are subject to availability and final verification of title and approvals. Prices, charges and specifications are indicative and may change without notice. Photos may be indicative. Please verify all details before making any payment.`;
}

/* ───────────────────────── field catalogue ───────────────────────── */

export type FieldDef = {
  key: keyof BrochureValues;
  label: string;
  /** Label printed on the brochure, when it differs. */
  doc?: string;
  source: "property" | "brochure";
  kind?: Kind;
  purpose?: Purpose;
  required?: boolean;
  /** Not blocking, but flagged on Review when empty. */
  recommended?: boolean;
  help?: string;
};

export const FIELDS: FieldDef[] = [
  { key: "title", label: "Brochure title", source: "property", required: true, help: "Short and specific, e.g. \"3 BHK in Vanya Heights, Sector 109\"." },
  { key: "tagline", label: "One-line summary", source: "brochure", help: "Optional line under the title. Your words, shown as written." },
  { key: "address", label: "Building / street", source: "property", recommended: true },
  { key: "locality", label: "Locality / sector", source: "property", required: true },
  { key: "city", label: "City", source: "property", required: true },
  { key: "state", label: "State", source: "property" },
  { key: "pincode", label: "PIN code", source: "property", recommended: true },
  { key: "map_url", label: "Map link", source: "brochure", recommended: true, help: "Paste a Google Maps link so buyers can find it." },
  { key: "landmark", label: "Nearby landmark", source: "brochure", help: "e.g. \"5 min from Dwarka Expressway toll\"" },

  { key: "price", label: "Price", source: "property", required: true },
  { key: "price_basis", label: "Price shown as", source: "brochure" },
  { key: "negotiable", label: "Negotiable", source: "property" },
  { key: "maintenance", label: "Maintenance", source: "brochure", recommended: true },
  { key: "deposit", label: "Security deposit", source: "brochure", purpose: "rent", recommended: true, help: "Amount in rupees. Often 2–3 months for homes, 3–6 months for offices." },
  { key: "lock_in", label: "Lock-in period", doc: "Lock-in", source: "brochure", purpose: "rent", kind: "commercial", help: "In months." },
  { key: "escalation", label: "Yearly rent increase", doc: "Rent escalation", source: "brochure", purpose: "rent", help: "Percent per year, e.g. 5." },
  { key: "tenant_pref", label: "Suitable for", doc: "Preferred tenants", source: "brochure", purpose: "rent", kind: "residential" },
  { key: "gst", label: "GST", source: "brochure" },
  { key: "govt_charges", label: "Stamp duty & registration", source: "brochure", purpose: "sale" },
  { key: "brokerage", label: "Brokerage", source: "brochure", help: "e.g. \"1% of price\" or \"One month's rent\". Leave empty to not mention it." },
  { key: "possession", label: "Possession", source: "property", recommended: true },
  { key: "possession_date", label: "Date", source: "brochure" },

  { key: "bhk", label: "Bedrooms (BHK)", doc: "Bedrooms", source: "property", kind: "residential", recommended: true },
  { key: "bathrooms", label: "Bathrooms", source: "property", kind: "residential" },
  { key: "balconies", label: "Balconies", source: "brochure", kind: "residential" },
  { key: "carpet_area", label: "Carpet area", source: "property", recommended: true },
  { key: "builtup_area", label: "Built-up area", source: "property" },
  { key: "super_area", label: "Super built-up area", source: "property", help: "Filled from the property's main Area." },
  { key: "furnishing", label: "Furnishing", source: "property", kind: "residential" },
  { key: "floor_no", label: "Floor", source: "property" },
  { key: "total_floors", label: "Total floors", source: "property" },
  { key: "facing", label: "Facing", source: "brochure", kind: "residential" },
  { key: "parking", label: "Parking", source: "brochure", help: "e.g. \"1 covered\" or \"8 cars, basement\"" },
  { key: "age", label: "Age / condition", source: "brochure", help: "e.g. \"New\", \"5 years old\", \"Recently renovated\"" },
  { key: "view", label: "View", source: "brochure", kind: "residential", help: "e.g. \"Park facing\"" },
  { key: "society", label: "Society / project", source: "property" },
  { key: "tower", label: "Tower / building", source: "brochure" },

  { key: "asset_type", label: "Property use", doc: "Type", source: "property", kind: "commercial", required: true },
  { key: "bathrooms", label: "Washrooms", source: "property", kind: "commercial" },
  { key: "frontage", label: "Frontage", source: "brochure", kind: "commercial", help: "In feet, e.g. 24." },
  { key: "ceiling_height", label: "Ceiling height", source: "brochure", kind: "commercial", help: "In feet, floor to slab." },
  { key: "access", label: "Entry / loading access", source: "brochure", kind: "commercial", help: "e.g. \"Separate entry, goods lift\"" },
  { key: "power_load", label: "Power load", source: "brochure", kind: "commercial", help: "In kVA, e.g. 40." },
  { key: "power_backup", label: "Power backup", source: "brochure", kind: "commercial" },
  { key: "fitout", label: "Fit-out", source: "property", kind: "commercial", recommended: true },
  { key: "suitable_uses", label: "Suitable for", source: "brochure", kind: "commercial" },
  { key: "zoning", label: "Permitted use / zoning", source: "brochure", kind: "commercial", help: "Only if you have it in writing, e.g. \"Commercial, approved by DTCP\"." },

  { key: "overview", label: "Overview", source: "property", recommended: true },
  { key: "highlights", label: "Key highlights", source: "brochure" },
  { key: "amenities", label: "Amenities", source: "property" },
  { key: "photos", label: "Photos", source: "property", recommended: true },

  { key: "contact_name", label: "Contact person", source: "property", required: true },
  { key: "contact_phone", label: "Phone", source: "property", required: true },
  { key: "contact_whatsapp", label: "WhatsApp", source: "property" },
  { key: "contact_email", label: "Email", source: "property" },
  { key: "office", label: "Office address", source: "property" },
];

export function fieldApplies(f: Pick<FieldDef, "kind" | "purpose">, kind: Kind, purpose: Purpose) {
  return (!f.kind || f.kind === kind) && (!f.purpose || f.purpose === purpose);
}

export function fieldDef(key: keyof BrochureValues, kind: Kind) {
  return FIELDS.find((f) => f.key === key && (!f.kind || f.kind === kind)) || FIELDS.find((f) => f.key === key);
}

/* ───────────────────────── prefill + merge ───────────────────────── */

const s = (v: unknown) => (v == null ? "" : String(v).trim());
const num = (v: unknown) => {
  if (v == null || v === "") return "";
  const n = Number(v);
  return Number.isFinite(n) ? String(Number(n.toFixed(2))) : s(v);
};

function assetFromType(t: string) {
  if (/shop|retail/i.test(t)) return "Retail shop";
  if (/showroom/i.test(t)) return "Showroom";
  if (/warehouse/i.test(t)) return "Warehouse";
  if (/industr|factory/i.test(t)) return "Industrial";
  if (/office/i.test(t)) return "Office";
  return t;
}

function possessionFrom(availability: string) {
  if (availability === "ready_to_move") return "ready";
  if (availability === "under_construction") return "under_construction";
  return "";
}

/** Values the property record already holds. */
export function prefillFromListing(l: BrochureListing, d: BrochureDealer): BrochureValues {
  const kind = kindOf(l.category, l.property_type);
  const purpose = purposeOf(l.listing_type);
  const lat = Number(l.lat);
  const lng = Number(l.lng);
  return {
    title: s(l.title),
    tagline: "",
    address: s(l.address),
    locality: s(l.locality),
    city: s(l.city),
    state: s(l.state),
    pincode: s(l.pincode),
    map_url: l.lat != null && l.lng != null && Number.isFinite(lat) && Number.isFinite(lng) && (lat || lng)
      ? `https://maps.google.com/?q=${lat},${lng}`
      : "",
    landmark: "",
    price: Number(l.price) > 0 ? num(l.price) : "",
    price_basis: purpose === "rent" ? "per_month" : "total",
    negotiable: l.negotiable ? "yes" : "no",
    maintenance: "",
    maintenance_basis: "per_month",
    deposit: "",
    lock_in: "",
    escalation: "",
    tenant_pref: "",
    gst: "",
    govt_charges: "",
    brokerage: "",
    charges: [],
    possession: possessionFrom(l.availability),
    possession_date: "",
    bhk: num(l.bhk),
    bathrooms: num(l.bathrooms),
    balconies: "",
    carpet_area: num(l.carpet_area),
    builtup_area: num(l.builtup_area),
    super_area: num(l.area),
    area_unit: s(l.area_unit) || "sqft",
    furnishing: kind === "residential" ? s(l.furnishing) : "",
    floor_no: s(l.floor_no),
    total_floors: num(l.total_floors),
    facing: "",
    parking: "",
    age: "",
    view: "",
    society: s(l.project_name),
    tower: "",
    asset_type: kind === "commercial" ? assetFromType(s(l.property_type)) : "",
    frontage: "",
    ceiling_height: "",
    access: "",
    power_load: "",
    power_backup: "",
    fitout: kind === "commercial" ? s(l.furnishing) : "",
    suitable_uses: [],
    zoning: "",
    overview: s(l.description),
    highlights: [],
    amenities: (l.amenities || []).map(s).filter(Boolean),
    photos: (l.images || []).filter(Boolean).map((url) => ({ url, caption: "" })),
    contact_name: s(d.owner_name),
    contact_phone: s(d.phone),
    contact_whatsapp: s(d.whatsapp),
    contact_email: s(d.email),
    office: s(d.office),
    show_website: d.website ? "yes" : "no",
    cta: CTA_OPTIONS[kind][0],
    terms_standard: "yes",
    terms_custom: "",
    hidden: [],
  };
}

/** Property values + saved brochure details. */
export function mergeDetails(base: BrochureValues, details: BrochureDetails | null | undefined): BrochureValues {
  if (!details || typeof details !== "object") return base;
  const out = { ...base } as Record<string, unknown>;
  for (const [k, v] of Object.entries(details)) {
    if (!(k in base) || v === undefined || v === null) continue;
    out[k] = v;
  }
  return out as BrochureValues;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** What to save: brochure-only values, plus property values the agent changed for this brochure. */
export function diffDetails(values: BrochureValues, base: BrochureValues): BrochureDetails {
  const out: Record<string, unknown> = {};
  for (const k of Object.keys(values) as (keyof BrochureValues)[]) {
    if (!same(values[k], base[k])) out[k] = values[k];
  }
  return out as BrochureDetails;
}

export function changedFromProperty(key: keyof BrochureValues, values: BrochureValues, base: BrochureValues) {
  return !same(values[key], base[key]) && Boolean(s(base[key] as unknown) || (Array.isArray(base[key]) && (base[key] as unknown[]).length));
}

/* ───────────────────────── formatting ───────────────────────── */

const UNIT_LABEL: Record<string, string> = { sqft: "sq ft", sqyd: "sq yd", sqm: "sq m", acre: "acre" };
export const unitLabel = (u: string) => UNIT_LABEL[u] || u || "sq ft";

export function fmtArea(v: string, unit: string) {
  const n = Number(v);
  if (!v || !Number.isFinite(n) || n <= 0) return "";
  return `${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })} ${unitLabel(unit)}`;
}

export function fmtNumber(v: string) {
  const n = Number(v);
  if (!v || !Number.isFinite(n)) return "";
  return n.toLocaleString("en-IN", { maximumFractionDigits: 1 });
}

function ordinal(n: number) {
  const r = n % 100;
  if (r >= 11 && r <= 13) return `${n}th`;
  return `${n}${["th", "st", "nd", "rd"][n % 10] || "th"}`;
}

export function fmtFloor(floor: string, total: string) {
  const f = floor.trim();
  const t = fmtNumber(total);
  if (!f) return t ? `${t} floors in building` : "";
  const label = /^(g|ground)$/i.test(f) ? "Ground floor" : /^\d+$/.test(f) ? `${ordinal(Number(f))} floor` : f;
  return t ? `${label} of ${t}` : label;
}

export function fmtMonth(v: string) {
  if (!/^\d{4}-\d{2}/.test(v)) return v;
  const [y, m] = v.split("-").map(Number);
  return new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric" }).format(new Date(y, m - 1, 1));
}

/** "+91 00000 71000" for Indian mobiles; otherwise as typed. */
export function fmtPhone(v: string) {
  const d = v.replace(/\D/g, "");
  const national = d.length === 12 && d.startsWith("91") ? d.slice(2) : d.length === 10 ? d : null;
  return national ? `+91 ${national.slice(0, 5)} ${national.slice(5)}` : v.trim();
}

export function moneyOrText(v: string) {
  const n = Number(String(v).replace(/[,₹\s]/g, ""));
  if (!(v && Number.isFinite(n) && n > 0 && /^[\d,₹\s.]+$/.test(v))) return v.trim();
  // Small per-sq-ft amounts keep their paise, e.g. ₹4.5.
  return n < 100 && !Number.isInteger(n) ? `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}` : formatInr(n);
}

export function priceText(v: BrochureValues, purpose: Purpose) {
  const n = Number(v.price);
  if (!(n > 0)) return { main: "Price on request", exact: "", basis: "" };
  const basis = PRICE_BASIS[purpose].find((b) => b.value === v.price_basis) || PRICE_BASIS[purpose][0];
  if (purpose === "rent") {
    return { main: formatInr(n), exact: "", basis: basis.doc };
  }
  return { main: inrCompact(n), exact: n >= 1e5 ? formatInr(n) : "", basis: basis.doc };
}

export function possessionText(v: BrochureValues) {
  if (v.possession === "ready") return "Ready to move";
  if (v.possession === "under_construction")
    return v.possession_date ? `Under construction, expected ${fmtMonth(v.possession_date)}` : "Under construction";
  if (v.possession === "available_from") return v.possession_date ? `Available from ${fmtMonth(v.possession_date)}` : "";
  return "";
}

/** For the key-facts strip, where the label already says "Possession". */
export function shortPossession(v: BrochureValues) {
  if (v.possession === "ready") return "Ready to move";
  if ((v.possession === "under_construction" || v.possession === "available_from") && v.possession_date)
    return fmtMonth(v.possession_date);
  return v.possession === "under_construction" ? "Under construction" : "";
}

/* ───────────────────────── the brochure view ───────────────────────── */

export type Row = { key: string; label: string; value: string };
export type Section = { key: string; title: string; rows: Row[] };

export type BrochureView = {
  kind: Kind;
  purpose: Purpose;
  eyebrow: string[];
  title: string;
  tagline: string;
  addressLine: string;
  mapUrl: string;
  landmark: string;
  ref: string;
  price: { main: string; exact: string; basis: string; negotiable: boolean };
  keyFacts: Row[];
  sections: Section[];
  highlights: string[];
  overview: string;
  amenities: string[];
  amenitiesTitle: string;
  suitableUses: string[];
  photos: BrochurePhoto[];
  contact: {
    business: string;
    name: string;
    phone: string;
    whatsapp: string;
    email: string;
    office: string;
    website: string;
    logo: string;
    cta: string;
  };
  terms: string[];
  dated: string;
};

export function isHidden(v: BrochureValues, key: string) {
  return v.hidden.includes(key);
}

export function buildView(
  v: BrochureValues,
  ctx: { listing: Pick<BrochureListing, "property_code" | "property_type" | "listing_type" | "category">; dealer: BrochureDealer; dated?: string },
): BrochureView {
  const kind = kindOf(ctx.listing.category, ctx.listing.property_type);
  const purpose = purposeOf(ctx.listing.listing_type);
  const show = (key: string, value: string) => (value && !isHidden(v, key) ? value : "");
  const row = (key: string, label: string, value: string): Row | null => (show(key, value) ? { key, label, value } : null);
  const rows = (...r: (Row | null)[]) => r.filter(Boolean) as Row[];
  const unit = v.area_unit;

  // Split every part on commas and drop repeats, so "Vanya Heights, Sector 109" + "Sector 109, Dwarka
  // Expressway" reads once. State and PIN go together at the end.
  const seen = new Set<string>();
  const addressLine = [v.address, v.locality, v.city, v.state]
    .flatMap((x) => x.split(","))
    .map((x) => x.trim())
    .filter((x) => {
      const k = x.toLowerCase();
      if (!x || seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .join(", ")
    .concat(v.pincode.trim() ? ` ${v.pincode.trim()}` : "");

  const typeLabel = kind === "commercial" ? v.asset_type || ctx.listing.property_type : ctx.listing.property_type;
  const possession = possessionText(v);
  const floor = fmtFloor(v.floor_no, v.total_floors);
  const maint =
    v.maintenance_basis === "included"
      ? "Included in rent"
      : v.maintenance
        ? `${moneyOrText(v.maintenance)} ${MAINTENANCE_BASIS.find((m) => m.value === v.maintenance_basis)?.label || ""}`.trim()
        : "";

  const area = {
    carpet: fmtArea(v.carpet_area, unit),
    builtup: fmtArea(v.builtup_area, unit),
    super: fmtArea(v.super_area, unit),
  };
  const mainArea = area.carpet ? `${area.carpet} carpet` : area.super ? `${area.super} super built-up` : area.builtup ? `${area.builtup} built-up` : "";

  const keyFacts: Row[] =
    kind === "residential"
      ? rows(
          row("bhk", "Bedrooms", v.bhk ? `${fmtNumber(v.bhk)} BHK` : ""),
          row("bathrooms", "Bathrooms", v.bathrooms ? `${fmtNumber(v.bathrooms)} bath` : ""),
          row("carpet_area", "Area", mainArea),
          row("floor_no", "Floor", floor),
          row("possession", "Possession", shortPossession(v)),
        )
      : rows(
          row("asset_type", "Type", typeLabel),
          row("super_area", "Area", area.super || area.carpet || area.builtup),
          row("floor_no", "Floor", floor),
          row("fitout", "Fit-out", v.fitout),
          row("possession", "Available", shortPossession(v)),
        );

  const gst = GST_OPTIONS.find((o) => o.value === v.gst && o.value)?.label || "";
  const govt = purpose === "sale" ? GOVT_OPTIONS.find((o) => o.value === v.govt_charges && o.value)?.label || "" : "";
  const charges = v.charges.filter((c) => c.label.trim()).map((c, i) => row(`charge_${i}`, c.label.trim(), moneyOrText(c.amount) || "As applicable"));
  const priceRows = rows(
    row("price", purpose === "rent" ? "Rent" : "Price", (() => {
      const p = priceText(v, purpose);
      return p.exact ? `${p.exact} (${p.basis.toLowerCase()})` : `${p.main}${p.basis ? ` ${purpose === "rent" ? p.basis : `(${p.basis.toLowerCase()})`}` : ""}`;
    })()),
    row("negotiable", "Negotiable", v.negotiable === "yes" ? "Yes" : "No"),
    row("maintenance", "Maintenance", maint),
    purpose === "rent" ? row("deposit", "Security deposit", moneyOrText(v.deposit)) : null,
    purpose === "rent" && kind === "commercial" ? row("lock_in", "Lock-in", v.lock_in ? `${fmtNumber(v.lock_in)} months` : "") : null,
    purpose === "rent" ? row("escalation", "Rent escalation", v.escalation ? `${fmtNumber(v.escalation)}% per year` : "") : null,
    row("gst", "GST", gst),
    row("govt_charges", "Stamp duty & registration", govt),
    row("brokerage", "Brokerage", v.brokerage.trim()),
    ...charges,
  );

  const sections: Section[] =
    kind === "residential"
      ? [
          {
            key: "home",
            title: "The home",
            rows: rows(
              row("bhk", "Configuration", [v.bhk && `${fmtNumber(v.bhk)} BHK`, v.bathrooms && `${fmtNumber(v.bathrooms)} bathrooms`, v.balconies && !isHidden(v, "balconies") && `${fmtNumber(v.balconies)} balconies`].filter(Boolean).join(" · ")),
              row("carpet_area", "Carpet area", area.carpet),
              row("builtup_area", "Built-up area", area.builtup !== area.super ? area.builtup : ""),
              row("super_area", "Super built-up area", area.super),
              row("furnishing", "Furnishing", v.furnishing),
              row("floor_no", "Floor", floor),
              row("facing", "Facing", v.facing),
              row("view", "View", v.view),
              row("parking", "Parking", v.parking),
              row("age", "Age / condition", v.age),
            ),
          },
          {
            key: "building",
            title: "Society & possession",
            rows: rows(
              row("society", "Society / project", v.society),
              row("tower", "Tower / building", v.tower),
              row("possession", "Possession", possession),
              purpose === "rent" ? row("tenant_pref", "Preferred tenants", v.tenant_pref) : null,
            ),
          },
          { key: "price", title: purpose === "rent" ? "Rent & charges" : "Price & charges", rows: priceRows },
        ]
      : [
          {
            key: "space",
            title: "The space",
            rows: rows(
              row("asset_type", "Type", typeLabel),
              row("super_area", "Super built-up / chargeable", area.super),
              row("builtup_area", "Built-up area", area.builtup !== area.super ? area.builtup : ""),
              row("carpet_area", "Carpet / usable area", area.carpet),
              row("floor_no", "Floor", floor),
              row("fitout", "Fit-out", v.fitout),
              row("bathrooms", "Washrooms", v.bathrooms ? fmtNumber(v.bathrooms) : ""),
              row("frontage", "Frontage", v.frontage ? `${fmtNumber(v.frontage)} ft` : ""),
              row("ceiling_height", "Ceiling height", v.ceiling_height ? `${fmtNumber(v.ceiling_height)} ft` : ""),
            ),
          },
          {
            key: "terms",
            title: purpose === "rent" ? "Lease terms" : "Price & charges",
            rows: rows(...priceRows, row("possession", "Available", possession)),
          },
          {
            key: "building",
            title: "Building & services",
            rows: rows(
              row("society", "Building / project", v.society),
              row("tower", "Tower / block", v.tower),
              row("access", "Entry / loading", v.access),
              row("parking", "Parking", v.parking),
              row("power_load", "Power load", v.power_load ? `${fmtNumber(v.power_load)} kVA` : ""),
              row("power_backup", "Power backup", v.power_backup),
              row("age", "Age / condition", v.age),
              row("zoning", "Permitted use", v.zoning),
            ),
          },
        ];

  const terms = [
    ...(v.terms_custom.trim() && !isHidden(v, "terms_custom") ? v.terms_custom.split(/\n+/).map((t) => t.trim()).filter(Boolean) : []),
    ...(v.terms_standard === "yes" ? [standardTerms(ctx.dealer.business_name)] : []),
  ];

  return {
    kind,
    purpose,
    eyebrow: [purposeLabel(kind, purpose, ctx.listing.listing_type), typeLabel, kind === "commercial" ? "Commercial" : ""].filter(Boolean),
    title: v.title || ctx.listing.property_type,
    tagline: show("tagline", v.tagline.trim()),
    addressLine,
    mapUrl: show("map_url", /^https?:\/\//i.test(v.map_url) ? v.map_url : ""),
    landmark: show("landmark", v.landmark.trim()),
    ref: ctx.listing.property_code,
    price: { ...priceText(v, purpose), negotiable: v.negotiable === "yes" && !isHidden(v, "negotiable") },
    keyFacts,
    sections: sections.map((sec) => ({ ...sec, rows: sec.rows })).filter((sec) => sec.rows.length > 0),
    highlights: isHidden(v, "highlights") ? [] : v.highlights.map((h) => h.trim()).filter(Boolean),
    overview: show("overview", v.overview.trim()),
    amenities: isHidden(v, "amenities") ? [] : v.amenities.filter(Boolean),
    amenitiesTitle: kind === "commercial" ? "Building facilities" : "Amenities",
    suitableUses: kind === "commercial" && !isHidden(v, "suitable_uses") ? v.suitable_uses : [],
    photos: isHidden(v, "photos") ? [] : v.photos.filter((p) => p.url),
    contact: {
      business: ctx.dealer.business_name,
      name: v.contact_name.trim(),
      phone: v.contact_phone.trim(),
      whatsapp: show("contact_whatsapp", v.contact_whatsapp.trim()),
      email: show("contact_email", v.contact_email.trim()),
      office: show("office", v.office.trim()),
      website: v.show_website === "yes" ? s(ctx.dealer.website) : "",
      logo: s(ctx.dealer.logo_url),
      cta: v.cta || CTA_OPTIONS[kind][0],
    },
    terms,
    dated: ctx.dated || "",
  };
}

/* ───────────────────────── checks ───────────────────────── */

export type Issue = { key: keyof BrochureValues; text: string; step: StepKey; blocking: boolean };
export type StepKey = "property" | "details" | "photos" | "contact" | "review";

const FIELD_STEP: Partial<Record<keyof BrochureValues, StepKey>> = {
  title: "property", tagline: "property", address: "property", locality: "property", city: "property", state: "property", pincode: "property", map_url: "property", landmark: "property",
  overview: "photos", highlights: "photos", amenities: "photos", photos: "photos", suitable_uses: "details",
  contact_name: "contact", contact_phone: "contact", contact_whatsapp: "contact", contact_email: "contact", office: "contact",
};
export const stepOf = (k: keyof BrochureValues): StepKey => FIELD_STEP[k] || "details";

const PHONE_OK = (v: string) => {
  const d = v.replace(/\D/g, "");
  return d.length === 10 || (d.length === 12 && d.startsWith("91"));
};

/** Format problems for one field, or "" when fine. */
export function fieldError(key: keyof BrochureValues, v: BrochureValues): string {
  const val = v[key];
  if (typeof val !== "string" || !val.trim()) return "";
  const t = val.trim();
  if (key === "pincode" && !/^\d{6}$/.test(t)) return "PIN code is 6 digits.";
  if (key === "map_url" && !/^https?:\/\/\S+$/i.test(t)) return "Paste the full link, starting with https://";
  if ((key === "contact_phone" || key === "contact_whatsapp") && !PHONE_OK(t)) return "Enter a 10-digit mobile number.";
  if (key === "contact_email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t)) return "This email doesn't look right.";
  const numeric: (keyof BrochureValues)[] = ["price", "bhk", "bathrooms", "balconies", "carpet_area", "builtup_area", "super_area", "total_floors", "frontage", "ceiling_height", "power_load", "lock_in", "escalation"];
  if (numeric.includes(key) && !(Number(t) >= 0 && Number.isFinite(Number(t)))) return "Numbers only.";
  if (key === "price" && !(Number(t) > 0)) return "Enter an amount above zero.";
  if (key === "escalation" && Number(t) > 50) return "Looks too high. Enter the percent, e.g. 5.";
  if (["carpet_area", "builtup_area"].includes(key) && Number(v.super_area) > 0 && Number(t) > Number(v.super_area))
    return "Bigger than the super built-up area. Check the numbers.";
  return "";
}

export function collectIssues(v: BrochureValues, kind: Kind, purpose: Purpose): Issue[] {
  const out: Issue[] = [];
  for (const f of FIELDS) {
    if (!fieldApplies(f, kind, purpose)) continue;
    const val = v[f.key];
    const empty = Array.isArray(val) ? val.length === 0 : !String(val ?? "").trim();
    const err = fieldError(f.key, v);
    if (err) out.push({ key: f.key, text: `${f.label}: ${err}`, step: stepOf(f.key), blocking: true });
    else if (empty && f.required) out.push({ key: f.key, text: `Add the ${f.label.toLowerCase()}`, step: stepOf(f.key), blocking: true });
    else if (empty && f.recommended && !isHidden(v, f.key))
      out.push({ key: f.key, text: `${f.label} is missing`, step: stepOf(f.key), blocking: false });
  }
  if (!v.carpet_area && !v.super_area && !v.builtup_area)
    out.push({ key: "carpet_area", text: "No area at all. Buyers ask for this first.", step: "details", blocking: false });
  if (v.possession === "available_from" && !v.possession_date)
    out.push({ key: "possession_date", text: "Pick the date it's available from", step: "details", blocking: false });
  if (v.photos.length > 0 && v.photos.every((p) => !p.caption.trim()))
    out.push({ key: "photos", text: "Photos have no captions", step: "photos", blocking: false });
  // de-dupe the area line
  return out.filter((x, i, arr) => arr.findIndex((y) => y.text === x.text) === i && !(x.key === "carpet_area" && !x.blocking && x.text.endsWith("is missing") && (v.super_area || v.builtup_area)));
}
