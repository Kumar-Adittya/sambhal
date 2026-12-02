/**
 * Marketing site settings. Change these in one place.
 *
 * DEMO_REQUEST_ENDPOINT: set NEXT_PUBLIC_DEMO_REQUEST_ENDPOINT to the URL that
 * stores "Book a demo" requests (for example /api/demo-requests once that
 * route exists). When it is set, every "Book a demo" button opens the on-site
 * form, which POSTs JSON and only shows success on a 2xx response. When it is
 * not set, the buttons keep the previous behaviour below (DEMO_BOOKING_URL),
 * because the form must never claim a request was saved when nothing stores it.
 */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://sambhal-nu.vercel.app").replace(/\/$/, "");

export const CONTACT_EMAIL = "hello@sambhalhub.in";

const demoMailto =
  `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent("Sambhal demo request")}` +
  `&body=${encodeURIComponent("Name:\nAgency:\nCity:\nTeam size:\nWhat you sell (resale, rentals, new projects):\n")}`;

export const DEMO_BOOKING_URL = process.env.NEXT_PUBLIC_DEMO_BOOKING_URL || demoMailto;

export const DEMO_REQUEST_ENDPOINT = process.env.NEXT_PUBLIC_DEMO_REQUEST_ENDPOINT?.trim() || "";

export const PRODUCT_TOUR = {
  src: "/marketing/product-tour.mp4",
  poster: "/marketing/product-tour-poster.webp",
  /** A real frame from the tour video (at 0:03), used as the clickable thumbnail. */
  thumbnail: "/marketing/product-tour-thumb.webp",
  captions: "/marketing/product-tour.vtt",
  duration: "40 sec",
};
