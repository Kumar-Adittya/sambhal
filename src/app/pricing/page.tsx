import type { Metadata } from "next";
import { redirect } from "next/navigation";

export const metadata: Metadata = {
  title: "Pricing · Sambhaal",
  description: "Plans and prices for Sambhaal, the real estate CRM for property dealers, brokers and growing teams.",
  alternates: { canonical: "/pricing" },
};

/**
 * Pricing is no longer a separate page — send visitors to the homepage and
 * open the shared Book a demo form.
 */
export default function PricingPage() {
  redirect("/?book-demo=pricing");
}
