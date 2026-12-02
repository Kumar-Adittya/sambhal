/**
 * Marketing site settings. Change these in one place.
 *
 * DEMO_REQUEST_ENDPOINT: where the "Book a demo" form POSTs. Defaults to the
 * app's own /api/demo-requests (stored in demo_requests, listed at
 * /admin/demo-requests). The form only shows success on a 2xx response.
 * Set NEXT_PUBLIC_DEMO_REQUEST_ENDPOINT=off to fall back to DEMO_BOOKING_URL.
 */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://sambhal-nu.vercel.app").replace(/\/$/, "");

export const CONTACT_EMAIL = "hello@sambhalhub.in";

const demoMailto =
  `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent("Sambhal demo request")}` +
  `&body=${encodeURIComponent("Name:\nAgency:\nCity:\nTeam size:\nWhat you sell (resale, rentals, new projects):\n")}`;

export const DEMO_BOOKING_URL = process.env.NEXT_PUBLIC_DEMO_BOOKING_URL || demoMailto;

const endpointSetting = process.env.NEXT_PUBLIC_DEMO_REQUEST_ENDPOINT?.trim() || "/api/demo-requests";
export const DEMO_REQUEST_ENDPOINT = endpointSetting === "off" ? "" : endpointSetting;

export const PRODUCT_TOUR = {
  src: "/marketing/product-tour.mp4",
  poster: "/marketing/product-tour-poster.webp",
  /** A real frame from the tour video (at 0:03), used as the clickable thumbnail. */
  thumbnail: "/marketing/product-tour-thumb.webp",
  captions: "/marketing/product-tour.vtt",
  duration: "40 sec",
};
