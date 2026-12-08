/**
 * Data for the Aravali Crest Realty walkthrough tenant (Gurugram).
 *
 * Every person, business, project and phone number here is invented for
 * product walkthroughs. Phone numbers follow the fictional +91 0xxxx scheme
 * (see isFictionalPhone) so they can never reach a real person.
 *
 * Times are relative: `d` is days ago (negative = in the future) and `h` is
 * the hour of day in IST, so the account always looks current on the day the
 * seed runs.
 */

export const WT_SLUG = "aravali-crest";
export const WT_OWNER_EMAIL = "ankit@aravalicrest.in";
export const WT_BUSINESS = "Aravali Crest Realty";
export const WT_CITY = "Gurugram";
export const WT_STATE = "Haryana";
export const WT_OFFICE_PHONE = "910000071000";

const U = (id: string) => `https://images.unsplash.com/${id}?w=1200&q=80`;
export const WT_IMG = {
  tower1: U("photo-1560518883-ce09059eeffa"),
  tower2: U("photo-1486406146926-c627a92ad1ab"),
  apt1: U("photo-1502672260266-1c1ef2d93688"),
  apt2: U("photo-1560448204-e02f11c3d0e2"),
  apt3: U("photo-1522708323590-d24dbb6b0267"),
  living: U("photo-1600585154340-be6161a56a0c"),
  luxury1: U("photo-1613490493576-7fde63acd811"),
  luxury2: U("photo-1600596542815-ffad4c1539a9"),
  villa1: U("photo-1564013799919-ab600027ffc6"),
  villa2: U("photo-1600047509807-ba8b95cdc5e4"),
  office1: U("photo-1497366216548-37526070297c"),
  office2: U("photo-1486406146926-c627a92ad1ab"),
};

export type AgentKey = "ankit" | "simran" | "rohit" | "neha" | "farhan";

export const WT_TEAM: Array<{
  key: AgentKey;
  name: string;
  email: string;
  availability: "available" | "busy" | "on_leave";
  weight: number;
}> = [
  { key: "ankit", name: "Ankit Bhardwaj", email: WT_OWNER_EMAIL, availability: "available", weight: 0.5 },
  { key: "simran", name: "Simran Kaur", email: "simran@aravalicrest.in", availability: "available", weight: 1 },
  { key: "rohit", name: "Rohit Yadav", email: "rohit@aravalicrest.in", availability: "busy", weight: 1 },
  { key: "neha", name: "Neha Chauhan", email: "neha@aravalicrest.in", availability: "available", weight: 1 },
  { key: "farhan", name: "Farhan Qureshi", email: "farhan@aravalicrest.in", availability: "available", weight: 0.8 },
];

export type BrandKey = "main" | "new";

export const WT_BRANDS: Array<{
  key: BrandKey;
  name: string;
  slug: string;
  isDefault: boolean;
  primary: string;
  accent: string;
  description: string;
  heroTitle: string;
  heroSubtitle: string;
}> = [
  {
    key: "main",
    name: "Aravali Crest Realty",
    slug: "aravali-crest",
    isDefault: true,
    primary: "#1F3A5F",
    accent: "#C08A3E",
    description:
      "Resale homes, builder floors, rentals and office space across Golf Course Extension Road, Sohna Road, DLF and Dwarka Expressway.",
    heroTitle: "Homes and offices across Gurugram, shortlisted for you",
    heroSubtitle:
      "Resale apartments, builder floors, rentals and office space, with visits arranged on your schedule.",
  },
  {
    key: "new",
    name: "Aravali Crest New Homes",
    slug: "new-homes",
    isDefault: false,
    primary: "#24452F",
    accent: "#C9A24B",
    description:
      "New launches and ready homes on Dwarka Expressway and in New Gurugram, with floor plans, payment plans and site visits.",
    heroTitle: "New homes on Dwarka Expressway and in New Gurugram",
    heroSubtitle: "Compare floor plans and payment plans, then visit the site with our team.",
  },
];

export type ProjectKey = "vanya" | "sundaram" | "kesar";

export const WT_PROJECTS: Array<{
  key: ProjectKey;
  brand: BrandKey;
  name: string;
  slug: string;
  type: "residential" | "commercial";
  locality: string;
  pincode: string;
  address: string;
  priceMin: number;
  priceMax: number;
  amenities: string[];
  gallery: string[];
  description: string;
  highlights: string;
}> = [
  {
    key: "vanya",
    brand: "new",
    name: "Vanya Heights",
    slug: "vanya-heights",
    type: "residential",
    locality: "Sector 109, Dwarka Expressway",
    pincode: "122006",
    address: "Sector 109, Dwarka Expressway, Gurugram",
    priceMin: 23500000,
    priceMax: 33500000,
    amenities: ["Clubhouse", "Swimming pool", "Jogging track", "Kids' play area", "EV charging", "3-tier security"],
    gallery: [WT_IMG.tower1, WT_IMG.living, WT_IMG.apt3],
    description:
      "Two 32-floor towers with 3BHK, 3BHK + study and 4BHK homes. RERA-registered, possession planned for December 2027.",
    highlights: "10 minutes to the Dwarka Expressway–NH 48 junction and about 25 minutes to IGI Airport T3.",
  },
  {
    key: "sundaram",
    brand: "new",
    name: "Sundaram Greens",
    slug: "sundaram-greens",
    type: "residential",
    locality: "Sector 89, New Gurugram",
    pincode: "122505",
    address: "Sector 89, New Gurugram",
    priceMin: 12800000,
    priceMax: 19500000,
    amenities: ["Central lawn", "Gym", "Power backup", "Covered parking", "School within 1 km"],
    gallery: [WT_IMG.apt2, WT_IMG.apt1, WT_IMG.living],
    description: "Ready-to-move 2BHK and 3BHK homes in a gated society with an occupancy certificate in hand.",
    highlights: "Close to the Southern Peripheral Road and the upcoming Sector 89 metro corridor.",
  },
  {
    key: "kesar",
    brand: "main",
    name: "Kesar Business Square",
    slug: "kesar-business-square",
    type: "commercial",
    locality: "Sector 66, Golf Course Extension Road",
    pincode: "122102",
    address: "Sector 66, Golf Course Extension Road, Gurugram",
    priceMin: 12000000,
    priceMax: 32000000,
    amenities: ["Food court", "Visitor parking", "Power backup", "High-speed lifts"],
    gallery: [WT_IMG.office1, WT_IMG.office2],
    description: "Office suites and ground-floor retail on Golf Course Extension Road, available for sale and lease.",
    highlights: "Frontage on Golf Course Extension Road with easy access from Sohna Road.",
  },
];

export type ListingSeed = {
  code: string;
  brand: BrandKey;
  project?: ProjectKey;
  title: string;
  type: string;
  listingType: "buy" | "rent" | "lease";
  category: "residential" | "commercial";
  locality: string;
  address: string;
  pincode: string;
  price: number;
  bhk: number | null;
  baths: number | null;
  area: number;
  carpet: number | null;
  furnishing: string | null;
  floor: string | null;
  totalFloors: number | null;
  amenities: string[];
  description: string;
  images: string[];
  availability: string;
  featured: boolean;
  /** Days since the listing was added. */
  d: number;
};

const GCER = "Golf Course Extension Road";

export const WT_LISTINGS: ListingSeed[] = [
  // Resale homes
  { code: "ACR-101", brand: "main", title: "Park-facing 3BHK in Sector 65", type: "Apartment", listingType: "buy", category: "residential", locality: `Sector 65, ${GCER}`, address: `Tower B, Sector 65, ${GCER}`, pincode: "122102", price: 29500000, bhk: 3, baths: 3, area: 1985, carpet: 1420, furnishing: "Semi-furnished", floor: "11", totalFloors: 24, amenities: ["Clubhouse", "Pool", "Gym", "2 covered parking"], description: "East-facing 3BHK overlooking the central park. Modular kitchen, wardrobes in all bedrooms, two covered parking slots.", images: [WT_IMG.apt1, WT_IMG.living], availability: "ready_to_move", featured: true, d: 70 },
  { code: "ACR-102", brand: "main", title: "4BHK corner apartment in Sector 65", type: "Apartment", listingType: "buy", category: "residential", locality: `Sector 65, ${GCER}`, address: `Tower D, Sector 65, ${GCER}`, pincode: "122102", price: 42000000, bhk: 4, baths: 5, area: 2750, carpet: 1980, furnishing: "Semi-furnished", floor: "17", totalFloors: 28, amenities: ["Clubhouse", "Pool", "Servant room", "3 covered parking"], description: "Corner unit with three balconies and a servant room. Owner-occupied and well maintained.", images: [WT_IMG.luxury1, WT_IMG.luxury2], availability: "ready_to_move", featured: true, d: 68 },
  { code: "ACR-103", brand: "main", title: "3BHK builder floor in DLF Phase 4", type: "Builder Floor", listingType: "buy", category: "residential", locality: "DLF Phase 4", address: "Galleria Market side, DLF Phase 4", pincode: "122009", price: 28000000, bhk: 3, baths: 3, area: 1800, carpet: 1500, furnishing: "Semi-furnished", floor: "2", totalFloors: 4, amenities: ["Lift", "Stilt parking", "Power backup"], description: "Second floor with lift and stilt parking, a short walk from Galleria Market.", images: [WT_IMG.apt3, WT_IMG.living], availability: "available", featured: false, d: 60 },
  { code: "ACR-104", brand: "main", title: "4BHK top floor with terrace, DLF Phase 5", type: "Builder Floor", listingType: "buy", category: "residential", locality: "DLF Phase 5", address: "Near Golf Course Road, DLF Phase 5", pincode: "122009", price: 46000000, bhk: 4, baths: 4, area: 2400, carpet: 2050, furnishing: "Unfurnished", floor: "4", totalFloors: 4, amenities: ["Private terrace", "Lift", "Stilt parking"], description: "Top floor with a 900 sq ft private terrace. Freshly built, with an occupancy certificate.", images: [WT_IMG.villa1, WT_IMG.villa2], availability: "available", featured: true, d: 58 },
  { code: "ACR-105", brand: "main", title: "2BHK ready-to-move in Sector 49", type: "Apartment", listingType: "buy", category: "residential", locality: "Sector 49, Sohna Road", address: "Sector 49, Sohna Road", pincode: "122018", price: 11800000, bhk: 2, baths: 2, area: 1310, carpet: 920, furnishing: "Semi-furnished", floor: "6", totalFloors: 14, amenities: ["Gym", "Power backup", "Covered parking"], description: "Compact 2BHK in a mature society close to schools and the Sohna Road market.", images: [WT_IMG.apt2], availability: "ready_to_move", featured: false, d: 55 },
  { code: "ACR-106", brand: "main", title: "Furnished 3BHK near Subhash Chowk", type: "Apartment", listingType: "buy", category: "residential", locality: "Sector 48, Sohna Road", address: "Near Subhash Chowk, Sector 48", pincode: "122018", price: 16500000, bhk: 3, baths: 3, area: 1720, carpet: 1250, furnishing: "Furnished", floor: "8", totalFloors: 16, amenities: ["Modular kitchen", "ACs in all rooms", "Pool"], description: "Fully furnished 3BHK with ACs, a modular kitchen and wardrobes.", images: [WT_IMG.living, WT_IMG.apt1], availability: "ready_to_move", featured: false, d: 50 },
  { code: "ACR-107", brand: "main", title: "3BHK with servant room in Sector 82", type: "Apartment", listingType: "buy", category: "residential", locality: "Sector 82, New Gurugram", address: "Sector 82, New Gurugram", pincode: "122004", price: 15500000, bhk: 3, baths: 3, area: 1850, carpet: 1330, furnishing: "Semi-furnished", floor: "9", totalFloors: 20, amenities: ["Clubhouse", "Servant room", "Covered parking"], description: "Spacious 3BHK with a servant room and a green view, close to NH 48.", images: [WT_IMG.apt3], availability: "ready_to_move", featured: false, d: 48 },
  { code: "ACR-108", brand: "main", title: "2BHK in Sector 84", type: "Apartment", listingType: "buy", category: "residential", locality: "Sector 84, New Gurugram", address: "Sector 84, New Gurugram", pincode: "122004", price: 9800000, bhk: 2, baths: 2, area: 1195, carpet: 860, furnishing: "Unfurnished", floor: "5", totalFloors: 18, amenities: ["Lift", "Power backup", "Covered parking"], description: "Well-priced 2BHK for first-time buyers. Society maintenance is up to date.", images: [WT_IMG.apt2], availability: "sold", featured: false, d: 66 },
  { code: "ACR-109", brand: "main", title: "200 sq yd residential plot in Sector 46", type: "Plot", listingType: "buy", category: "residential", locality: "Sector 46", address: "Sector 46, Gurugram", pincode: "122003", price: 44000000, bhk: null, baths: null, area: 1800, carpet: null, furnishing: null, floor: null, totalFloors: null, amenities: ["Park facing", "HUDA sector", "Freehold"], description: "Freehold HUDA plot on a 12 m road, facing a park. Clear title.", images: [], availability: "available", featured: false, d: 62 },
  // New homes (projects)
  { code: "ACR-201", brand: "new", project: "vanya", title: "Vanya Heights 3BHK, Dwarka Expressway", type: "Apartment", listingType: "buy", category: "residential", locality: "Sector 109, Dwarka Expressway", address: "Vanya Heights, Sector 109", pincode: "122006", price: 23500000, bhk: 3, baths: 3, area: 1975, carpet: 1380, furnishing: "Unfurnished", floor: "14", totalFloors: 32, amenities: ["Clubhouse", "Pool", "EV charging"], description: "3BHK in Tower A with a construction-linked payment plan. Possession planned for December 2027.", images: [WT_IMG.tower1, WT_IMG.living], availability: "under_construction", featured: true, d: 72 },
  { code: "ACR-202", brand: "new", project: "vanya", title: "Vanya Heights 3BHK + study", type: "Apartment", listingType: "buy", category: "residential", locality: "Sector 109, Dwarka Expressway", address: "Vanya Heights, Sector 109", pincode: "122006", price: 27000000, bhk: 3, baths: 4, area: 2250, carpet: 1575, furnishing: "Unfurnished", floor: "21", totalFloors: 32, amenities: ["Clubhouse", "Study room", "EV charging"], description: "3BHK with a separate study. Higher floor with an open view towards the expressway.", images: [WT_IMG.tower1, WT_IMG.apt3], availability: "under_construction", featured: false, d: 72 },
  { code: "ACR-203", brand: "new", project: "vanya", title: "Vanya Heights 4BHK", type: "Apartment", listingType: "buy", category: "residential", locality: "Sector 109, Dwarka Expressway", address: "Vanya Heights, Sector 109", pincode: "122006", price: 33500000, bhk: 4, baths: 5, area: 2850, carpet: 2000, furnishing: "Unfurnished", floor: "26", totalFloors: 32, amenities: ["Clubhouse", "Servant room", "3 parking slots"], description: "Large 4BHK with a servant room and three parking slots.", images: [WT_IMG.tower1, WT_IMG.luxury2], availability: "under_construction", featured: true, d: 72 },
  { code: "ACR-204", brand: "new", project: "sundaram", title: "Sundaram Greens 2BHK, Sector 89", type: "Apartment", listingType: "buy", category: "residential", locality: "Sector 89, New Gurugram", address: "Sundaram Greens, Sector 89", pincode: "122505", price: 12800000, bhk: 2, baths: 2, area: 1365, carpet: 960, furnishing: "Semi-furnished", floor: "7", totalFloors: 19, amenities: ["Central lawn", "Gym", "Covered parking"], description: "Ready 2BHK facing the central lawn. Occupancy certificate received.", images: [WT_IMG.apt2, WT_IMG.apt1], availability: "ready_to_move", featured: false, d: 64 },
  { code: "ACR-205", brand: "new", project: "sundaram", title: "Sundaram Greens 3BHK, Sector 89", type: "Apartment", listingType: "buy", category: "residential", locality: "Sector 89, New Gurugram", address: "Sundaram Greens, Sector 89", pincode: "122505", price: 18500000, bhk: 3, baths: 3, area: 1890, carpet: 1340, furnishing: "Semi-furnished", floor: "12", totalFloors: 19, amenities: ["Central lawn", "Gym", "2 covered parking"], description: "Ready 3BHK with two covered parking slots and a school within 1 km.", images: [WT_IMG.apt1, WT_IMG.living], availability: "ready_to_move", featured: true, d: 64 },
  { code: "ACR-206", brand: "new", project: "sundaram", title: "Sundaram Greens 3BHK corner unit", type: "Apartment", listingType: "buy", category: "residential", locality: "Sector 89, New Gurugram", address: "Sundaram Greens, Sector 89", pincode: "122505", price: 19500000, bhk: 3, baths: 3, area: 1960, carpet: 1390, furnishing: "Semi-furnished", floor: "15", totalFloors: 19, amenities: ["Corner unit", "Gym", "2 covered parking"], description: "Corner 3BHK with cross ventilation and a wraparound balcony.", images: [WT_IMG.apt3, WT_IMG.apt1], availability: "sold", featured: false, d: 74 },
  // Rentals
  { code: "ACR-301", brand: "main", title: "Furnished 3BHK for rent in Sector 65", type: "Apartment", listingType: "rent", category: "residential", locality: `Sector 65, ${GCER}`, address: `Tower A, Sector 65, ${GCER}`, pincode: "122102", price: 78000, bhk: 3, baths: 3, area: 1985, carpet: 1420, furnishing: "Furnished", floor: "9", totalFloors: 24, amenities: ["Pool", "Gym", "Pets allowed"], description: "Fully furnished, available immediately. Two months' deposit, 11-month agreement.", images: [WT_IMG.living, WT_IMG.apt1], availability: "ready_to_move", featured: true, d: 40 },
  { code: "ACR-302", brand: "main", title: "2BHK for rent in Sector 49, Sohna Road", type: "Apartment", listingType: "rent", category: "residential", locality: "Sector 49, Sohna Road", address: "Sector 49, Sohna Road", pincode: "122018", price: 38000, bhk: 2, baths: 2, area: 1250, carpet: 880, furnishing: "Semi-furnished", floor: "4", totalFloors: 12, amenities: ["Power backup", "Covered parking"], description: "Semi-furnished 2BHK close to offices on Sohna Road. Available from the 1st of next month.", images: [WT_IMG.apt2], availability: "available", featured: false, d: 30 },
  { code: "ACR-303", brand: "main", title: "Semi-furnished 3BHK for rent in DLF Phase 4", type: "Builder Floor", listingType: "rent", category: "residential", locality: "DLF Phase 4", address: "DLF Phase 4", pincode: "122009", price: 62000, bhk: 3, baths: 3, area: 1700, carpet: 1450, furnishing: "Semi-furnished", floor: "1", totalFloors: 4, amenities: ["Lift", "Stilt parking"], description: "First floor with a lift, close to Galleria Market and the Rapid Metro.", images: [WT_IMG.apt3], availability: "rented", featured: false, d: 45 },
  { code: "ACR-304", brand: "main", title: "2BHK for rent in Sector 106", type: "Apartment", listingType: "rent", category: "residential", locality: "Sector 106, Dwarka Expressway", address: "Sector 106, Dwarka Expressway", pincode: "122006", price: 32000, bhk: 2, baths: 2, area: 1300, carpet: 900, furnishing: "Semi-furnished", floor: "10", totalFloors: 22, amenities: ["Clubhouse", "Covered parking"], description: "Newer society on Dwarka Expressway with a quick drive to Delhi.", images: [WT_IMG.apt1], availability: "available", featured: false, d: 25 },
  { code: "ACR-305", brand: "main", title: "4BHK builder floor for rent in DLF Phase 5", type: "Builder Floor", listingType: "rent", category: "residential", locality: "DLF Phase 5", address: "DLF Phase 5", pincode: "122009", price: 115000, bhk: 4, baths: 4, area: 2400, carpet: 2050, furnishing: "Semi-furnished", floor: "2", totalFloors: 4, amenities: ["Lift", "Stilt parking", "Servant room"], description: "Spacious floor near Golf Course Road. Suitable for families or a company lease.", images: [WT_IMG.villa2], availability: "available", featured: false, d: 20 },
  // Commercial
  { code: "ACR-401", brand: "main", project: "kesar", title: "Furnished office, 1,450 sq ft, Kesar Business Square", type: "Office", listingType: "lease", category: "commercial", locality: `Sector 66, ${GCER}`, address: `Kesar Business Square, Sector 66, ${GCER}`, pincode: "122102", price: 145000, bhk: null, baths: 2, area: 1450, carpet: 1100, furnishing: "Furnished", floor: "5", totalFloors: 9, amenities: ["22 workstations", "2 cabins", "Pantry"], description: "Plug-and-play office with 22 workstations, two cabins and a meeting room.", images: [WT_IMG.office1], availability: "rented", featured: false, d: 57 },
  { code: "ACR-402", brand: "main", project: "kesar", title: "Office space for sale, 980 sq ft, Kesar Business Square", type: "Office", listingType: "buy", category: "commercial", locality: `Sector 66, ${GCER}`, address: `Kesar Business Square, Sector 66, ${GCER}`, pincode: "122102", price: 13200000, bhk: null, baths: 1, area: 980, carpet: 720, furnishing: "Bare shell", floor: "3", totalFloors: 9, amenities: ["Visitor parking", "Power backup"], description: "Bare-shell office suite, suitable for your own use or for leasing.", images: [WT_IMG.office2], availability: "available", featured: true, d: 35 },
  { code: "ACR-403", brand: "main", project: "kesar", title: "Ground-floor retail shop in Sector 66", type: "Shop", listingType: "lease", category: "commercial", locality: `Sector 66, ${GCER}`, address: `Kesar Business Square, Sector 66, ${GCER}`, pincode: "122102", price: 210000, bhk: null, baths: 1, area: 620, carpet: 560, furnishing: "Bare shell", floor: "G", totalFloors: 9, amenities: ["Road frontage", "Visitor parking"], description: "Ground-floor shop with road frontage, suited to a pharmacy, café or clinic.", images: [WT_IMG.office2], availability: "available", featured: false, d: 33 },
  { code: "ACR-404", brand: "main", title: "Bare-shell office floor, 3,200 sq ft, Sector 44", type: "Office", listingType: "lease", category: "commercial", locality: "Sector 44", address: "Institutional Area, Sector 44", pincode: "122003", price: 420000, bhk: null, baths: 4, area: 3200, carpet: 2600, furnishing: "Bare shell", floor: "3", totalFloors: 6, amenities: ["Full floor", "Power backup", "Car parking for 8"], description: "Full floor in the Sector 44 institutional area, close to HUDA City Centre metro.", images: [WT_IMG.office1, WT_IMG.tower2], availability: "available", featured: false, d: 28 },
];

export type Activity = [d: number, h: number, type: string, body: string, agent?: AgentKey];
export type VisitSeed = {
  d: number;
  h: number;
  status: "scheduled" | "completed" | "no_show" | "rescheduled";
  listing?: string;
  people: number;
  notes: string;
  outcome?: string;
  feedback?: string;
};
export type QuoteSeed = {
  number: string;
  d: number;
  status: "sent" | "viewed" | "revised" | "accepted";
  negotiated: number;
  stampDutyPct: number;
  brokeragePct: number;
  parking?: number;
  maintenance?: number;
  token: number;
  possession: string;
  notes: string;
};

export type LeadSeed = {
  name: string;
  email?: string;
  status:
    | "new"
    | "contacted"
    | "interested"
    | "site_visit_scheduled"
    | "follow_up_required"
    | "converted"
    | "lost";
  source: string;
  sourceDetail?: string;
  externalId?: string;
  agent: AgentKey;
  listing: string;
  intent: "buy" | "rent" | "lease";
  budget: [number, number];
  message: string;
  d: number;
  h: number;
  priority: "low" | "medium" | "high";
  followUp?: [d: number, h: number];
  activities: Activity[];
  visits?: VisitSeed[];
  callback?: { d: number; h: number; query: string; status: "pending" | "completed"; notes?: string };
  quote?: QuoteSeed;
};

const L = 100000; // one lakh
const CR = 10000000; // one crore

export const WT_LEADS: LeadSeed[] = [
  // ---------- New enquiries ----------
  {
    name: "Aditya Sehgal", status: "new", source: "99acres", externalId: "99A-48213751", agent: "simran", listing: "ACR-102",
    intent: "buy", budget: [3.8 * CR, 4.4 * CR], d: 0, h: 10.7, priority: "high", followUp: [0, 17],
    message: "Is the 4BHK on a high floor? Looking to shift by March.",
    activities: [[0, 10.8, "assignment", "Assigned to Simran Kaur"]],
    callback: { d: 0, h: 18.5, query: "Wants a call after office hours about the Sector 65 4BHK", status: "pending" },
  },
  {
    name: "Pooja Arora", status: "new", source: "website", sourceDetail: "Microsite enquiry form", agent: "rohit", listing: "ACR-205",
    intent: "buy", budget: [1.7 * CR, 1.9 * CR], d: 0, h: 9.25, priority: "high", followUp: [0, 16],
    message: "Need a ready-to-move 3BHK. Kids' school is in Sector 89.",
    activities: [[0, 9.3, "assignment", "Assigned to Rohit Yadav"]],
  },
  {
    name: "Manish Tanwar", status: "new", source: "magicbricks", externalId: "MB-77120934", agent: "neha", listing: "ACR-302",
    intent: "rent", budget: [35000, 40000], d: 1, h: 19.3, priority: "medium", followUp: [-1, 11],
    message: "Moving from Noida for a new job on Sohna Road. Need the flat from the 1st.",
    activities: [[1, 19.4, "assignment", "Assigned to Neha Chauhan"]],
  },
  {
    name: "Shreya Bansal", status: "new", source: "whatsapp", agent: "rohit", listing: "ACR-201",
    intent: "buy", budget: [2.2 * CR, 2.5 * CR], d: 1, h: 13.1, priority: "high", followUp: [0, 18.5],
    message: "Please share Vanya Heights floor plans and the payment plan.",
    activities: [
      [1, 13.2, "assignment", "Assigned to Rohit Yadav"],
      [1, 13.6, "whatsapp", "Shared the Vanya Heights brochure and the 3BHK floor plan.", "rohit"],
    ],
  },
  {
    name: "Gaurav Ahlawat", status: "new", source: "housing", externalId: "HSG-30418826", agent: "simran", listing: "ACR-104",
    intent: "buy", budget: [4.3 * CR, 4.8 * CR], d: 2, h: 11.5, priority: "medium", followUp: [-1, 12],
    message: "Looking for a top floor with a terrace in DLF Phase 5.",
    activities: [[2, 11.6, "assignment", "Assigned to Simran Kaur"]],
    callback: { d: -1, h: 12, query: "Asked for a callback tomorrow at noon", status: "pending" },
  },
  {
    name: "Karthik Iyer", status: "new", source: "website", sourceDetail: "Property page enquiry", agent: "neha", listing: "ACR-304",
    intent: "rent", budget: [30000, 34000], d: 2, h: 21.2, priority: "medium", followUp: [-1, 10.5],
    message: "Relocating from Bengaluru in January. Need a 2BHK near Dwarka Expressway.",
    activities: [[2, 21.3, "assignment", "Assigned to Neha Chauhan"]],
  },
  {
    name: "Sameer Khan", status: "new", source: "qr", sourceDetail: "Site board QR, Kesar Business Square", agent: "farhan", listing: "ACR-402",
    intent: "buy", budget: [1.2 * CR, 1.4 * CR], d: 3, h: 16.75, priority: "medium", followUp: [-2, 11],
    message: "Saw the board at Kesar Business Square. Please share details of the 980 sq ft unit.",
    activities: [[3, 16.8, "assignment", "Assigned to Farhan Qureshi"]],
  },
  {
    name: "Nidhi Kapoor", status: "new", source: "facebook", sourceDetail: "New Gurugram 2BHK ad", agent: "rohit", listing: "ACR-204",
    intent: "buy", budget: [1.2 * CR, 1.35 * CR], d: 3, h: 20, priority: "medium", followUp: [-1, 15],
    message: "Buying my first home. Do you have home loan tie-ups?",
    activities: [[3, 20.1, "assignment", "Assigned to Rohit Yadav"]],
  },

  // ---------- Contacted ----------
  {
    name: "Harpreet Singh Gill", status: "contacted", source: "referral", sourceDetail: "Referred by Bhavna Taneja", agent: "simran", listing: "ACR-101",
    intent: "buy", budget: [2.8 * CR, 3.1 * CR], d: 5, h: 12, priority: "high", followUp: [-1, 11],
    message: "Family of four. Want a park-facing 3BHK on Golf Course Extension Road.",
    activities: [
      [5, 12.5, "call", "Spoke for 10 minutes. Open to Sector 62 or 65, needs two parking slots.", "simran"],
      [4, 11, "whatsapp", "Shared three options on Golf Course Extension Road, including the Sector 65 park-facing unit.", "simran"],
      [4, 11.1, "status_change", "Status changed to contacted"],
    ],
    callback: { d: 4, h: 18, query: "Wanted to discuss parking and maintenance charges", status: "completed", notes: "Maintenance is ₹4.2 per sq ft. Two covered slots confirmed." },
  },
  {
    name: "Anjali Mehra", status: "contacted", source: "99acres", externalId: "99A-48170342", agent: "neha", listing: "ACR-105",
    intent: "buy", budget: [1.1 * CR, 1.25 * CR], d: 6, h: 10, priority: "medium", followUp: [-2, 12],
    message: "Looking for a ready-to-move 2BHK on Sohna Road.",
    activities: [
      [6, 11, "call", "Home loan pre-approved for ₹90 L. Wants to move in before school reopens.", "neha"],
      [6, 11.1, "status_change", "Status changed to contacted"],
    ],
  },
  {
    name: "Deepak Rathi", status: "contacted", source: "magicbricks", externalId: "MB-77098815", agent: "rohit", listing: "ACR-107",
    intent: "buy", budget: [1.45 * CR, 1.6 * CR], d: 7, h: 14, priority: "medium", followUp: [0, 19],
    message: "Interested in the Sector 82 3BHK. Is the price negotiable?",
    activities: [
      [7, 15, "call", "Did not pick up. Sent a WhatsApp introduction.", "rohit"],
      [6, 12, "call", "Spoke with him. Prefers a higher floor and is comparing Sector 82 with Sector 84.", "rohit"],
      [6, 12.1, "status_change", "Status changed to contacted"],
    ],
    callback: { d: 0, h: 19, query: "Will call back after discussing with his wife", status: "pending" },
  },
  {
    name: "Megha Jindal", status: "contacted", source: "website", sourceDetail: "Microsite enquiry form", agent: "neha", listing: "ACR-301",
    intent: "rent", budget: [70000, 80000], d: 4, h: 18, priority: "medium", followUp: [-1, 17],
    message: "Need a furnished 3BHK. We have a small dog.",
    activities: [
      [4, 19, "whatsapp", "Shared photos and society rules. Owner confirmed pets are allowed.", "neha"],
      [3, 10, "status_change", "Status changed to contacted"],
    ],
  },
  {
    name: "Varun Dahiya", status: "contacted", source: "walk_in", agent: "ankit", listing: "ACR-109",
    intent: "buy", budget: [4.2 * CR, 4.6 * CR], d: 8, h: 12, priority: "medium", followUp: [-3, 12],
    message: "Wants a 200 sq yd plot in Sector 45 or 46 to build for his family.",
    activities: [
      [8, 12.5, "note", "Walked into the office. Building for his own family, so a park-facing plot is a priority.", "ankit"],
      [6, 16, "call", "Shared the Sector 46 plot. He will check the area with his architect this weekend.", "ankit"],
      [6, 16.1, "status_change", "Status changed to contacted"],
    ],
  },
  {
    name: "Tanvi Saxena", status: "contacted", source: "instagram", agent: "rohit", listing: "ACR-203",
    intent: "buy", budget: [3.2 * CR, 3.5 * CR], d: 9, h: 21, priority: "low", followUp: [-6, 11],
    message: "Upgrading to a 4BHK. Will sell our current flat in Sector 56 first.",
    activities: [
      [8, 11, "call", "Needs to sell her Sector 56 flat first. Asked us to check back in a week.", "rohit"],
      [8, 11.1, "status_change", "Status changed to contacted"],
    ],
  },
  {
    name: "Rahul Choudhary", status: "contacted", source: "housing", externalId: "HSG-30377102", agent: "farhan", listing: "ACR-403",
    intent: "lease", budget: [1.8 * L, 2.2 * L], d: 10, h: 13, priority: "medium", followUp: [1, 16],
    message: "Pharmacy franchise. Need a ground-floor shop with road frontage.",
    activities: [
      [10, 14, "call", "Pharmacy franchisee. Needs at least 500 sq ft on the ground floor.", "farhan"],
      [10, 14.1, "status_change", "Status changed to contacted"],
    ],
    callback: { d: -1, h: 11, query: "Wants to discuss rent escalation and lock-in", status: "pending" },
  },

  // ---------- Visit booked ----------
  {
    name: "Ishita Goel", status: "site_visit_scheduled", source: "99acres", externalId: "99A-48055219", agent: "simran", listing: "ACR-101",
    intent: "buy", budget: [2.9 * CR, 3.1 * CR], d: 12, h: 11, priority: "high", followUp: [-1, 13],
    message: "Is the park-facing 3BHK still available?",
    activities: [
      [12, 12, "call", "Confirmed availability. She wants to see it with her husband.", "simran"],
      [3, 17, "site_visit_scheduled", "Visit booked for ACR-101", "simran"],
      [3, 17.1, "status_change", "Status changed to site_visit_scheduled"],
    ],
    visits: [{ d: -1, h: 11, status: "scheduled", people: 2, notes: "Meet at the Tower B lobby. Owner will be present." }],
  },
  {
    name: "Amandeep Sandhu", status: "site_visit_scheduled", source: "referral", sourceDetail: "Referred by Ira Chopra", agent: "simran", listing: "ACR-104",
    intent: "buy", budget: [4.4 * CR, 4.7 * CR], d: 10, h: 17, priority: "high", followUp: [-2, 18],
    message: "Looking for a top-floor builder floor with a terrace.",
    activities: [
      [10, 18, "call", "Wants a terrace for family gatherings. Budget is flexible for the right floor.", "simran"],
      [2, 12, "site_visit_scheduled", "Visit booked for ACR-104", "simran"],
      [2, 12.1, "status_change", "Status changed to site_visit_scheduled"],
    ],
    visits: [{ d: -2, h: 16.5, status: "scheduled", people: 3, notes: "Coming with his parents. Keep the terrace unlocked." }],
  },
  {
    name: "Priyanka Verma", status: "site_visit_scheduled", source: "whatsapp", agent: "rohit", listing: "ACR-205",
    intent: "buy", budget: [1.75 * CR, 1.9 * CR], d: 8, h: 20, priority: "high", followUp: [0, 20],
    message: "Can I see the 3BHK at Sundaram Greens this week?",
    activities: [
      [8, 20.5, "whatsapp", "Shared the floor plan and the occupancy certificate.", "rohit"],
      [1, 18, "site_visit_scheduled", "Visit booked for ACR-205", "rohit"],
      [1, 18.1, "status_change", "Status changed to site_visit_scheduled"],
    ],
    visits: [{ d: 0, h: 17.5, status: "scheduled", people: 2, notes: "Evening slot after office. Show the 12th-floor unit." }],
  },
  {
    name: "Kunal Sood", status: "site_visit_scheduled", source: "website", sourceDetail: "Project page enquiry", agent: "rohit", listing: "ACR-202",
    intent: "buy", budget: [2.6 * CR, 2.8 * CR], d: 14, h: 10, priority: "medium", followUp: [-3, 10],
    message: "Works from home and needs a study. Interested in the 3BHK + study.",
    activities: [
      [14, 11, "call", "Works from home, so the separate study matters. Compared all three Vanya layouts.", "rohit"],
      [5, 16, "site_visit_scheduled", "Visit booked for ACR-202", "rohit"],
      [2, 10, "note", "He asked to move the visit to the weekend. Rebooked for Saturday.", "rohit"],
    ],
    visits: [
      { d: 1, h: 11, status: "rescheduled", people: 1, notes: "Moved at the buyer's request." },
      { d: -3, h: 11.5, status: "scheduled", people: 2, notes: "Show the show flat and the Tower A site." },
    ],
  },
  {
    name: "Swati Mittal", status: "site_visit_scheduled", source: "magicbricks", externalId: "MB-77104456", agent: "neha", listing: "ACR-305",
    intent: "rent", budget: [1.1 * L, 1.2 * L], d: 6, h: 12, priority: "medium", followUp: [-1, 19],
    message: "Company lease for a senior manager. Need a 4BHK near Golf Course Road.",
    activities: [
      [6, 13, "call", "Company lease. HR will need the owner's PAN and property papers.", "neha"],
      [2, 15, "site_visit_scheduled", "Visit booked for ACR-305", "neha"],
      [2, 15.1, "status_change", "Status changed to site_visit_scheduled"],
    ],
    visits: [{ d: -1, h: 18, status: "scheduled", people: 2, notes: "Owner's caretaker will open the floor." }],
  },
  {
    name: "Abhishek Rana", status: "site_visit_scheduled", source: "housing", externalId: "HSG-30366480", agent: "farhan", listing: "ACR-404",
    intent: "lease", budget: [4 * L, 4.5 * L], d: 11, h: 11, priority: "medium", followUp: [-4, 10],
    message: "IT services firm expanding. Need about 3,000 sq ft near the metro.",
    activities: [
      [11, 12, "call", "Team of 45 expanding to 70. Needs a space near HUDA City Centre metro.", "farhan"],
      [4, 11, "site_visit_scheduled", "Visit booked for ACR-404", "farhan"],
      [4, 11.1, "status_change", "Status changed to site_visit_scheduled"],
    ],
    visits: [{ d: -4, h: 12, status: "scheduled", people: 3, notes: "Founder and admin head attending. Check the power backup load." }],
  },

  // ---------- Interested (four negotiating with quotations) ----------
  {
    name: "Sonal Agarwal", status: "interested", source: "99acres", externalId: "99A-47911308", agent: "simran", listing: "ACR-102",
    intent: "buy", budget: [4 * CR, 4.3 * CR], d: 30, h: 11, priority: "high", followUp: [-1, 12],
    message: "Looking for a 4BHK in a gated society on Golf Course Extension Road.",
    activities: [
      [30, 12, "call", "Moving from Vasant Kunj. Wants a 4BHK with a servant room.", "simran"],
      [23, 16, "site_visit_scheduled", "Visit booked for ACR-102", "simran"],
      [22, 13, "note", "Liked the layout and light. Asked if ₹3.95 Cr is possible.", "simran"],
      [21, 11, "status_change", "Status changed to interested"],
      [6, 15, "note", "Owner is open to ₹4.05 Cr. Quotation shared.", "simran"],
      [2, 18, "call", "Comparing with one more option. Will revert after the weekend.", "simran"],
    ],
    visits: [{ d: 22, h: 11.5, status: "completed", people: 3, notes: "Visited with her husband and mother.", outcome: "Interested, negotiating on price", feedback: "Liked the light and the corner layout. Wants the price closer to ₹4 Cr." }],
    quote: { number: "QT-ACR-1041", d: 6, status: "viewed", negotiated: 4.05 * CR, stampDutyPct: 5, brokeragePct: 1, token: 10 * L, possession: "Ready to move", notes: "Stamp duty at 5% for a woman buyer. Owner can hand over in 45 days." },
  },
  {
    name: "Nitin Grover", status: "interested", source: "website", sourceDetail: "Project page enquiry", agent: "rohit", listing: "ACR-201",
    intent: "buy", budget: [2.3 * CR, 2.4 * CR], d: 26, h: 19, priority: "high", followUp: [0, 12],
    message: "Want a 3BHK on Dwarka Expressway with a payment plan.",
    activities: [
      [26, 20, "call", "Works near Aerocity, so Dwarka Expressway suits him.", "rohit"],
      [19, 12, "site_visit_scheduled", "Visit booked for ACR-201", "rohit"],
      [17, 10, "status_change", "Status changed to interested"],
      [3, 14, "note", "Developer agreed to include one parking slot at ₹2.31 Cr. Quotation sent.", "rohit"],
    ],
    visits: [{ d: 18, h: 11, status: "completed", people: 2, notes: "Saw the show flat and the Tower A site.", outcome: "Interested, wants a better deal on parking", feedback: "Happy with the layout and the construction progress." }],
    quote: { number: "QT-ACR-1042", d: 3, status: "sent", negotiated: 2.31 * CR, stampDutyPct: 7, brokeragePct: 0, parking: 4 * L, maintenance: 1.98 * L, token: 5 * L, possession: "Possession planned for December 2027", notes: "Construction-linked plan: 10% at booking, the rest in stages." },
  },
  {
    name: "Ayesha Siddiqui", status: "interested", source: "referral", sourceDetail: "Referred by Siddharth Nair", agent: "neha", listing: "ACR-106",
    intent: "buy", budget: [1.55 * CR, 1.65 * CR], d: 24, h: 13, priority: "high", followUp: [-2, 11],
    message: "Want a furnished 3BHK so we can move in quickly.",
    activities: [
      [24, 14, "call", "Moving from Lucknow. Prefers furnished so they can move in straight away.", "neha"],
      [16, 12, "site_visit_scheduled", "Visit booked for ACR-106", "neha"],
      [14, 18, "status_change", "Status changed to interested"],
      [9, 12, "note", "First quotation at ₹1.62 Cr shared.", "neha"],
      [4, 16, "note", "Revised to ₹1.60 Cr. Owner keeps the modular kitchen and ACs.", "neha"],
    ],
    visits: [{ d: 15, h: 16, status: "completed", people: 2, notes: "Visited with her brother.", outcome: "Interested, asked for a revised price", feedback: "Liked the furnishing. Asked about the ACs and wardrobes." }],
    callback: { d: 5, h: 12, query: "Wanted to confirm what furniture stays", status: "completed", notes: "Owner leaves the ACs, wardrobes and modular kitchen." },
    quote: { number: "QT-ACR-1043", d: 4, status: "revised", negotiated: 1.6 * CR, stampDutyPct: 5, brokeragePct: 1, token: 3 * L, possession: "Ready to move", notes: "Revised offer. ACs, wardrobes and the modular kitchen are included." },
  },
  {
    name: "Mohit Bhatia", status: "interested", source: "magicbricks", externalId: "MB-76981120", agent: "farhan", listing: "ACR-402",
    intent: "buy", budget: [1.25 * CR, 1.32 * CR], d: 21, h: 12, priority: "medium", followUp: [-1, 15],
    message: "Buying an office to lease out. What rent can it get?",
    activities: [
      [21, 13, "call", "Investor. Expects about 6% rental yield.", "farhan"],
      [13, 11, "site_visit_scheduled", "Visit booked for ACR-402", "farhan"],
      [11, 17, "status_change", "Status changed to interested"],
      [5, 12, "note", "Quotation at ₹1.27 Cr sent. He is checking the expected rent.", "farhan"],
    ],
    visits: [{ d: 12, h: 12, status: "completed", people: 1, notes: "Checked the third-floor suite and the parking.", outcome: "Interested, checking expected rent", feedback: "Satisfied with the building. Wants a rent estimate in writing." }],
    quote: { number: "QT-ACR-1044", d: 5, status: "sent", negotiated: 1.27 * CR, stampDutyPct: 7, brokeragePct: 1, token: 5 * L, possession: "Ready for fit-outs", notes: "Expected rent is ₹68,000–72,000 a month, based on recent leases in the building." },
  },
  {
    name: "Ruchi Malik", status: "interested", source: "website", sourceDetail: "Microsite enquiry form", agent: "simran", listing: "ACR-103",
    intent: "buy", budget: [2.6 * CR, 2.8 * CR], d: 19, h: 18, priority: "medium", followUp: [-2, 11],
    message: "Prefer a builder floor near Galleria Market.",
    activities: [
      [19, 19, "call", "Wants to be close to her parents in DLF Phase 4.", "simran"],
      [10, 15, "site_visit_scheduled", "Visit booked for ACR-103", "simran"],
      [9, 18, "status_change", "Status changed to interested"],
      [9, 18.2, "note", "Wants to see it again in daylight with her father.", "simran"],
    ],
    visits: [{ d: 9, h: 17, status: "completed", people: 2, notes: "Evening visit.", outcome: "Interested, wants a second visit", feedback: "Liked the location. Wants to check the daylight in the rooms." }],
  },
  {
    name: "Sandeep Hooda", status: "interested", source: "walk_in", agent: "rohit", listing: "ACR-107",
    intent: "buy", budget: [1.5 * CR, 1.55 * CR], d: 17, h: 11, priority: "medium", followUp: [-3, 12],
    message: "Wants a 3BHK in New Gurugram close to NH 48.",
    activities: [
      [17, 11.5, "note", "Came to the office with his wife. Works in Manesar.", "rohit"],
      [11, 16, "site_visit_scheduled", "Visit booked for ACR-107", "rohit"],
      [10, 18, "status_change", "Status changed to interested"],
    ],
    visits: [{ d: 10, h: 12, status: "completed", people: 2, notes: "Saw the 9th-floor unit.", outcome: "Interested", feedback: "Good fit for the commute. Checking a home loan with his bank." }],
  },
  {
    name: "Kavita Joshi", status: "interested", source: "housing", externalId: "HSG-30290017", agent: "neha", listing: "ACR-302",
    intent: "rent", budget: [36000, 38000], d: 13, h: 10, priority: "medium", followUp: [-1, 11],
    message: "Need a 2BHK on Sohna Road for my family.",
    activities: [
      [13, 11, "call", "Works in Udyog Vihar. Two children.", "neha"],
      [8, 12, "site_visit_scheduled", "Visit booked for ACR-302", "neha"],
      [7, 16, "status_change", "Status changed to interested"],
      [7, 16.2, "note", "Liked the flat. Checking her commute to Udyog Vihar.", "neha"],
    ],
    visits: [{ d: 7, h: 11, status: "completed", people: 3, notes: "Visited with her husband and son.", outcome: "Interested", feedback: "Liked the flat. Wants to check the morning traffic." }],
  },
  {
    name: "Arjun Sethi", status: "interested", source: "instagram", agent: "rohit", listing: "ACR-203",
    intent: "buy", budget: [3.3 * CR, 3.4 * CR], d: 20, h: 21, priority: "medium", followUp: [-4, 11],
    message: "Looking at the Vanya Heights 4BHK for my family.",
    activities: [
      [19, 11, "call", "Joint family, so the 4BHK with a servant room fits.", "rohit"],
      [12, 15, "site_visit_scheduled", "Visit booked for ACR-203", "rohit"],
      [11, 17, "status_change", "Status changed to interested"],
    ],
    visits: [{ d: 11, h: 15, status: "completed", people: 4, notes: "Visited the site office and the show flat.", outcome: "Interested", feedback: "Liked the show flat. Wants to compare with a ready-to-move option." }],
  },

  // ---------- Follow-up needed ----------
  {
    name: "Divya Khurana", status: "follow_up_required", source: "99acres", externalId: "99A-47870064", agent: "simran", listing: "ACR-104",
    intent: "buy", budget: [4.4 * CR, 4.6 * CR], d: 33, h: 12, priority: "medium", followUp: [-5, 11],
    message: "Interested in DLF Phase 5 floors with a terrace.",
    activities: [
      [33, 13, "call", "Selling her flat in Delhi to fund this purchase.", "simran"],
      [26, 12, "site_visit_scheduled", "Visit booked for ACR-104", "simran"],
      [24, 18, "note", "Waiting on the sale of their Delhi flat. Check back after the 15th.", "simran"],
      [24, 18.1, "status_change", "Status changed to follow_up_required"],
    ],
    visits: [{ d: 25, h: 11, status: "completed", people: 2, notes: "Visited with her husband.", outcome: "Liked it, funds pending", feedback: "Loved the terrace. Can decide once the Delhi flat is sold." }],
  },
  {
    name: "Prateek Jain", status: "follow_up_required", source: "website", sourceDetail: "Project page enquiry", agent: "rohit", listing: "ACR-202",
    intent: "buy", budget: [2.6 * CR, 2.75 * CR], d: 28, h: 9, priority: "medium", followUp: [0, 15],
    message: "Interested in the 3BHK + study at Vanya Heights.",
    activities: [
      [28, 10, "call", "Interested in the study layout.", "rohit"],
      [22, 12, "site_visit_scheduled", "Visit booked for ACR-202", "rohit"],
      [19, 10, "call", "Missed the visit because of office travel. Wants to rebook.", "rohit"],
      [19, 10.1, "status_change", "Status changed to follow_up_required"],
    ],
    visits: [{ d: 20, h: 11, status: "no_show", people: 1, notes: "Buyer did not arrive. Phone unreachable that morning." }],
  },
  {
    name: "Shalini Dutta", status: "follow_up_required", source: "magicbricks", externalId: "MB-76902381", agent: "neha", listing: "ACR-301",
    intent: "rent", budget: [72000, 78000], d: 18, h: 15, priority: "medium", followUp: [2, 12],
    message: "Need a furnished 3BHK through a company lease.",
    activities: [
      [18, 16, "call", "Needs a company lease with HR approval.", "neha"],
      [14, 12, "site_visit_scheduled", "Visit booked for ACR-301", "neha"],
      [12, 17, "note", "Liked the flat. Waiting for HR approval of the company lease.", "neha"],
      [12, 17.1, "status_change", "Status changed to follow_up_required"],
    ],
    visits: [{ d: 13, h: 12, status: "completed", people: 1, notes: "Weekday visit.", outcome: "Liked it, waiting on HR", feedback: "Flat suits her needs. HR needs the owner's documents." }],
  },
  {
    name: "Rakesh Phogat", status: "follow_up_required", source: "walk_in", agent: "ankit", listing: "ACR-109",
    intent: "buy", budget: [4.2 * CR, 4.5 * CR], d: 40, h: 11, priority: "high", followUp: [-1, 12],
    message: "Wants a plot to build a family home.",
    activities: [
      [40, 11.5, "note", "Walk-in. Builds homes for his own family, so the papers must be clean.", "ankit"],
      [35, 12, "site_visit_scheduled", "Visit booked for ACR-109", "ankit"],
      [33, 16, "status_change", "Status changed to interested"],
      [8, 12, "whatsapp", "Shared the title papers and the NOC copies.", "ankit"],
      [8, 12.1, "status_change", "Status changed to follow_up_required"],
    ],
    visits: [{ d: 34, h: 11, status: "completed", people: 2, notes: "Plot visit with his son.", outcome: "Interested, document check", feedback: "Liked the park-facing plot. Asked for the title papers." }],
  },
  {
    name: "Neeraj Kataria", status: "follow_up_required", source: "housing", externalId: "HSG-30212954", agent: "farhan", listing: "ACR-404",
    intent: "lease", budget: [3.8 * L, 4.3 * L], d: 22, h: 12, priority: "low", followUp: [-7, 11],
    message: "Need a full floor for a back-office team.",
    activities: [
      [22, 13, "call", "Back-office team of 60. Board approval needed above ₹4 L a month.", "farhan"],
      [17, 11, "site_visit_scheduled", "Visit booked for ACR-404", "farhan"],
      [15, 18, "note", "Board approval pending for 3,200 sq ft. Asked us to check in next week.", "farhan"],
      [15, 18.1, "status_change", "Status changed to follow_up_required"],
    ],
    visits: [{ d: 16, h: 15, status: "completed", people: 2, notes: "Visited with the admin head.", outcome: "Shortlisted, approval pending", feedback: "Floor plate works. Needs board approval." }],
  },

  // ---------- Deals closed ----------
  {
    name: "Ira Chopra", status: "converted", source: "referral", sourceDetail: "Existing client referral", agent: "rohit", listing: "ACR-206",
    intent: "buy", budget: [1.9 * CR, 2 * CR], d: 62, h: 12, priority: "high",
    message: "Want a corner 3BHK at Sundaram Greens.",
    activities: [
      [62, 13, "call", "Wants a corner unit for cross ventilation.", "rohit"],
      [56, 12, "site_visit_scheduled", "Visit booked for ACR-206", "rohit"],
      [55, 18, "status_change", "Status changed to interested"],
      [49, 10, "site_visit_scheduled", "Second visit booked with her parents", "rohit"],
      [42, 12, "note", "Quotation at ₹1.92 Cr shared.", "rohit"],
      [40, 17, "note", "Quotation accepted. Token of ₹5 L received.", "rohit"],
      [34, 16, "status_change", "Status changed to converted"],
    ],
    visits: [
      { d: 55, h: 11, status: "completed", people: 2, notes: "First visit.", outcome: "Interested", feedback: "Liked the corner layout." },
      { d: 48, h: 11, status: "completed", people: 4, notes: "Second visit with her parents.", outcome: "Ready to book", feedback: "Parents approved. Discussed the token amount." },
    ],
    quote: { number: "QT-ACR-1038", d: 42, status: "accepted", negotiated: 1.92 * CR, stampDutyPct: 5, brokeragePct: 1, token: 5 * L, possession: "Ready to move", notes: "Agreement within 30 days of the token. Registry after the loan is disbursed." },
  },
  {
    name: "Yash Gupta", status: "converted", source: "99acres", externalId: "99A-47602217", agent: "rohit", listing: "ACR-108",
    intent: "buy", budget: [95 * L, 1 * CR], d: 52, h: 11, priority: "medium",
    message: "First home. 2BHK under ₹1 Cr in New Gurugram.",
    activities: [
      [52, 12, "call", "First-time buyer with a loan from his employer's bank.", "rohit"],
      [47, 12, "site_visit_scheduled", "Visit booked for ACR-108", "rohit"],
      [45, 17, "status_change", "Status changed to interested"],
      [30, 18, "note", "Bank valuation done. Loan sanction letter expected in two weeks.", "rohit"],
      [12, 15, "note", "Agreed at ₹96.5 L. Agreement to sell signed.", "rohit"],
      [12, 15.1, "status_change", "Status changed to converted"],
    ],
    visits: [{ d: 46, h: 12, status: "completed", people: 2, notes: "Visited with his father.", outcome: "Ready to book", feedback: "Happy with the price and the society." }],
  },
  {
    name: "Bhavna Taneja", status: "converted", source: "website", sourceDetail: "Microsite enquiry form", agent: "neha", listing: "ACR-303",
    intent: "rent", budget: [58000, 62000], d: 38, h: 10, priority: "medium",
    message: "Need a 3BHK floor for rent in DLF Phase 4.",
    activities: [
      [38, 11, "call", "Moving within Gurugram for her children's school.", "neha"],
      [34, 12, "site_visit_scheduled", "Visit booked for ACR-303", "neha"],
      [33, 18, "status_change", "Status changed to interested"],
      [24, 16, "note", "Rent agreement signed for 11 months at ₹62,000.", "neha"],
      [24, 16.1, "status_change", "Status changed to converted"],
    ],
    visits: [{ d: 33, h: 11, status: "completed", people: 2, notes: "Visited with her husband.", outcome: "Finalised", feedback: "Liked the floor and the location." }],
  },
  {
    name: "Siddharth Nair", status: "converted", source: "magicbricks", externalId: "MB-76655103", agent: "farhan", listing: "ACR-401",
    intent: "lease", budget: [1.4 * L, 1.5 * L], d: 45, h: 12, priority: "high",
    message: "Need a ready office for 20 people on Golf Course Extension Road.",
    activities: [
      [45, 13, "call", "Startup team of 18. Needs a plug-and-play office.", "farhan"],
      [41, 12, "site_visit_scheduled", "Visit booked for ACR-401", "farhan"],
      [39, 17, "status_change", "Status changed to interested"],
      [25, 12, "note", "Term sheet agreed. Legal team is reviewing the lease deed.", "farhan"],
      [9, 15, "note", "Lease signed at ₹1.45 L a month with a 3-year lock-in.", "farhan"],
      [9, 15.1, "status_change", "Status changed to converted"],
    ],
    visits: [{ d: 40, h: 12, status: "completed", people: 2, notes: "Visited with the co-founder.", outcome: "Finalised", feedback: "Workstations and cabins fit their team." }],
  },

  // ---------- Lost ----------
  {
    name: "Mansi Oberoi", status: "lost", source: "facebook", sourceDetail: "New Gurugram 3BHK ad", agent: "rohit", listing: "ACR-205",
    intent: "buy", budget: [1.6 * CR, 1.8 * CR], d: 47, h: 20, priority: "low",
    message: "Looking for a 3BHK in New Gurugram.",
    activities: [
      [46, 11, "call", "Comparing several societies in Sectors 86 to 89.", "rohit"],
      [41, 12, "site_visit_scheduled", "Visit booked for ACR-205", "rohit"],
      [29, 13, "note", "Bought a resale flat in Sector 86 through a relative.", "rohit"],
      [29, 13.1, "status_change", "Status changed to lost"],
    ],
    visits: [{ d: 40, h: 12, status: "completed", people: 2, notes: "Weekend visit.", outcome: "Comparing options", feedback: "Liked the society but found the price high." }],
  },
  {
    name: "Ritu Bhalla", status: "lost", source: "housing", externalId: "HSG-30140278", agent: "simran", listing: "ACR-102",
    intent: "buy", budget: [3 * CR, 3.3 * CR], d: 35, h: 12, priority: "low",
    message: "Looking for a 4BHK on Golf Course Extension Road.",
    activities: [
      [35, 13, "call", "Budget is about ₹1 Cr below 4BHK prices on Golf Course Extension Road.", "simran"],
      [33, 11, "whatsapp", "Shared 3BHK options within her budget.", "simran"],
      [26, 12, "note", "She has decided to look for a 4BHK in New Gurugram instead.", "simran"],
      [26, 12.1, "status_change", "Status changed to lost"],
    ],
  },
];

/** WhatsApp threads, stored only. Nothing is sent. */
export const WT_CONVERSATIONS: Array<{
  lead: string;
  agent: AgentKey;
  unread: number;
  status: "human" | "bot";
  inbox: "open" | "assigned" | "resolved";
  labels: string[];
  followUp: boolean;
  msgs: Array<[d: number, h: number, dir: "inbound" | "outbound", body: string, auto?: boolean]>;
}> = [
  {
    lead: "Shreya Bansal", agent: "rohit", unread: 1, status: "human", inbox: "assigned", labels: ["New launch"], followUp: true,
    msgs: [
      [1, 13.1, "inbound", "Hi, please share Vanya Heights floor plans and the payment plan."],
      [1, 13.15, "outbound", "Thanks for your message. Which BHK and budget are you looking at?", true],
      [1, 13.3, "inbound", "3BHK, around 2.3–2.4 Cr."],
      [1, 13.6, "outbound", "Hi Shreya, Rohit here from Aravali Crest. Sharing the 3BHK floor plan and the construction-linked payment plan."],
      [0, 9.5, "inbound", "Thanks. Is there a show flat I can see on Sunday?"],
    ],
  },
  {
    lead: "Priyanka Verma", agent: "rohit", unread: 0, status: "human", inbox: "assigned", labels: ["Visit booked"], followUp: false,
    msgs: [
      [8, 20, "inbound", "Can I see the 3BHK at Sundaram Greens this week?"],
      [8, 20.5, "outbound", "Sure. Sharing the floor plan and the occupancy certificate. Which day suits you?"],
      [1, 17.5, "inbound", "Tomorrow evening after 5 works for me."],
      [1, 18, "outbound", "Booked for tomorrow at 5:30 pm. I'll meet you at the main gate."],
      [1, 18.2, "inbound", "Perfect, thank you!"],
    ],
  },
  {
    lead: "Megha Jindal", agent: "neha", unread: 2, status: "human", inbox: "assigned", labels: ["Rental"], followUp: true,
    msgs: [
      [4, 18.5, "inbound", "Hi, is the furnished 3BHK in Sector 65 available? We have a small dog."],
      [4, 19, "outbound", "Hi Megha, yes it's available. The owner is fine with pets. Sharing photos and the society rules."],
      [0, 11, "inbound", "Thanks. What is the deposit?"],
      [0, 11.1, "inbound", "Also, is there a power backup for the full flat?"],
    ],
  },
  {
    lead: "Swati Mittal", agent: "neha", unread: 0, status: "human", inbox: "assigned", labels: ["Company lease", "Visit booked"], followUp: false,
    msgs: [
      [6, 12.5, "inbound", "Need a 4BHK floor near Golf Course Road for a senior colleague. Company lease."],
      [6, 13, "outbound", "Hi Swati, the DLF Phase 5 floor at ₹1.15 L fits well. HR will need the owner's PAN and papers, which we can share."],
      [2, 15, "outbound", "Your visit is booked for tomorrow at 6 pm. The caretaker will open the floor."],
      [2, 15.3, "inbound", "Great, see you then."],
    ],
  },
  {
    lead: "Nitin Grover", agent: "rohit", unread: 1, status: "human", inbox: "assigned", labels: ["Quotation sent"], followUp: true,
    msgs: [
      [3, 14, "outbound", "Hi Nitin, the developer has agreed to ₹2.31 Cr with one parking slot included. Sending the quotation now."],
      [3, 14.1, "outbound", "Quotation QT-ACR-1042 for Vanya Heights 3BHK, Tower A."],
      [3, 19, "inbound", "Thanks Rohit. Can the club membership be waived?"],
      [0, 10, "inbound", "Any update on the club membership?"],
    ],
  },
  {
    lead: "Ayesha Siddiqui", agent: "neha", unread: 0, status: "human", inbox: "assigned", labels: ["Negotiation"], followUp: false,
    msgs: [
      [5, 11.5, "inbound", "Will the ACs and wardrobes stay with the flat?"],
      [5, 12, "outbound", "Yes. The owner leaves the ACs, wardrobes and the modular kitchen."],
      [4, 16, "outbound", "Sharing the revised quotation at ₹1.60 Cr."],
      [4, 17, "inbound", "Thank you. I'll discuss it with my husband tonight."],
    ],
  },
  {
    lead: "Rakesh Phogat", agent: "ankit", unread: 0, status: "human", inbox: "open", labels: ["Plot"], followUp: true,
    msgs: [
      [9, 11, "inbound", "Ankit ji, please send the plot papers."],
      [8, 12, "outbound", "Sharing the title papers and the NOC copies. Your lawyer can go through them."],
      [8, 12.2, "inbound", "Received. Will revert after my lawyer checks."],
    ],
  },
  {
    lead: "Harpreet Singh Gill", agent: "simran", unread: 0, status: "human", inbox: "assigned", labels: ["Resale"], followUp: false,
    msgs: [
      [4, 11, "outbound", "Hi Harpreet, sharing three park-facing 3BHK options on Golf Course Extension Road."],
      [4, 13, "inbound", "The Sector 65 one looks good. What's the maintenance?"],
      [4, 18.2, "outbound", "It's ₹4.2 per sq ft a month, and two covered slots are included."],
    ],
  },
  {
    lead: "Kavita Joshi", agent: "neha", unread: 1, status: "human", inbox: "assigned", labels: ["Rental"], followUp: true,
    msgs: [
      [7, 16, "outbound", "Thanks for visiting today. Let me know once you've checked the commute."],
      [0, 8.5, "inbound", "Drove to Udyog Vihar this morning, it took 35 minutes. Can we discuss the rent?"],
    ],
  },
  {
    lead: "Sameer Khan", agent: "farhan", unread: 1, status: "bot", inbox: "open", labels: ["Commercial"], followUp: false,
    msgs: [
      [3, 16.75, "inbound", "Hi, saw the board at Kesar Business Square. Details of the 980 sq ft office please."],
      [3, 16.8, "outbound", "Thanks for your interest. The 980 sq ft suite is ₹1.32 Cr. Would you like a call from our team?", true],
      [3, 17, "inbound", "Yes, call me tomorrow afternoon."],
    ],
  },
  {
    lead: "Yash Gupta", agent: "rohit", unread: 0, status: "human", inbox: "resolved", labels: ["Closed"], followUp: false,
    msgs: [
      [12, 15.5, "outbound", "Congratulations on your new home, Yash! The agreement copy is shared on email."],
      [12, 16, "inbound", "Thank you Rohit, really appreciate the help."],
    ],
  },
];

export const WT_QUICK_REPLIES: Array<[string, string]> = [
  ["Ask budget and area", "Thanks for reaching out. What budget, BHK and area are you looking at?"],
  ["Offer a visit", "I can arrange a visit this week. Would weekday evening or Sunday morning suit you?"],
  ["Share floor plan", "Sharing the floor plan and price sheet. Happy to explain the payment plan on a call."],
  ["Documents for rent", "For the rent agreement we'll need ID proof, a recent photo and a company letter if it's a company lease."],
  ["Home loan help", "We work with leading banks for home loans and can arrange a call with a loan officer."],
  ["Visit reminder", "Reminder: your property visit is tomorrow. I'll share the location pin in the morning."],
];
