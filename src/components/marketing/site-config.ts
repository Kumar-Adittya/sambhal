/**
 * Marketing site settings. Change these in one place.
 *
 * DEMO_BOOKING_URL: set NEXT_PUBLIC_DEMO_BOOKING_URL (for example a calendar
 * booking page) to replace the email fallback. Until then "Book a demo"
 * opens an email to the contact address already used on /pricing.
 */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://sambhal-nu.vercel.app").replace(/\/$/, "");

export const CONTACT_EMAIL = "hello@sambhalhub.in";

const demoMailto =
  `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent("Sambhal demo request")}` +
  `&body=${encodeURIComponent("Name:\nAgency:\nCity:\nTeam size:\nWhat you sell (resale, rentals, new projects):\n")}`;

export const DEMO_BOOKING_URL = process.env.NEXT_PUBLIC_DEMO_BOOKING_URL || demoMailto;

export const PRODUCT_TOUR = {
  src: "/marketing/product-tour.mp4",
  poster: "/marketing/product-tour-poster.webp",
  duration: "42 sec",
};

/** Demo tenants seeded in src/lib/seed.ts. Their agencies, listings and people are fictional. */
export const DEMO_MICROSITES = [
  { slug: "aura-estates", name: "Aura Estates", city: "Mumbai", template: "Luxury template" },
  { slug: "nestfind", name: "NestFind Realty", city: "Pune", template: "Marketplace template" },
  { slug: "sharma-properties", name: "Sharma Properties", city: "Delhi", template: "Professional template" },
];
