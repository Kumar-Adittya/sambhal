import type { Metadata } from "next";
import Link from "next/link";
import { SambhalLogo } from "@/components/brand/sambhal-logo";
import { ensureSeeded } from "@/lib/db";
import { listPublicPlans, getPlanFeatures } from "@/lib/billing/plans";
import { Badge } from "@/components/ui/badge";
import "@/app/(marketing)/marketing.css";
import { BookDemoButton, DemoRequestDialog } from "@/components/marketing/demo-request";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Pricing · Sambhaal",
  description: "Plans and prices for Sambhaal, the real estate CRM for property dealers, brokers and growing teams.",
  alternates: { canonical: "/pricing" },
};

export default async function PricingPage() {
  await ensureSeeded();
  const plans = await listPublicPlans();
  const withFeatures = await Promise.all(
    plans.map(async (p) => ({ ...p, features: await getPlanFeatures(p.id) })),
  );

  return (
    <div className="min-h-screen bg-[var(--background)]">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
        <Link href="/" aria-label="Sambhaal home" className="text-foreground">
          <SambhalLogo uid="sl-pricing" className="h-7 w-auto" />
        </Link>
        <div className="flex gap-2">
          <Link href="/login" className="rounded-md border border-[var(--border)] bg-white px-4 py-2 text-sm">
            Sign in
          </Link>
          <BookDemoButton className="rounded-md bg-[var(--primary)] px-4 py-2 text-sm text-white" placement="pricing-header">
            Book a demo
          </BookDemoButton>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 pb-20 pt-8">
        <h1 className="font-display text-4xl text-[var(--foreground)]">Plans for every dealer desk</h1>
        <p className="mt-3 max-w-2xl text-[var(--muted-foreground)]">
          Every plan includes the lead CRM, property inventory and your own microsite. Pay by UPI, bank
          transfer or cash; features switch on once we verify the payment.
        </p>

        <div className="mt-10 grid gap-5 md:grid-cols-2 xl:grid-cols-4">
          {withFeatures.map((plan) => (
            <div
              key={plan.id}
              className="flex flex-col rounded-2xl border border-[var(--border)] bg-white p-5 shadow-sm"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-lg font-semibold">{plan.name}</h2>
                {plan.code === "growth" && <Badge tone="brand">Popular</Badge>}
              </div>
              <p className="mt-2 text-sm text-[var(--muted-foreground)]">{plan.description}</p>
              <p className="mt-5 text-3xl font-semibold">
                {plan.is_custom || Number(plan.price_inr_monthly) <= 0
                  ? "Custom"
                  : `₹${Number(plan.price_inr_monthly).toLocaleString("en-IN")}`}
                {!plan.is_custom && Number(plan.price_inr_monthly) > 0 && (
                  <span className="text-sm font-normal text-[var(--muted-foreground)]">/mo</span>
                )}
              </p>
              {Number(plan.price_inr_yearly) > 0 && (
                <p className="text-xs text-[var(--muted-foreground)]">
                  or ₹{Number(plan.price_inr_yearly).toLocaleString("en-IN")}/yr
                </p>
              )}
              <ul className="mt-4 flex-1 space-y-1.5 text-sm text-[var(--muted-foreground)]">
                <li>{plan.features.max_listings} listings</li>
                <li>{plan.features.max_agents} agent seat(s)</li>
                <li>{plan.features.whatsapp_inbox ? "WhatsApp inbox" : "Basic CRM"}</li>
                <li>{plan.features.portal_integrations ? "Portal integrations" : "QR + microsite"}</li>
                <li>{plan.features.automations ? "Automations" : "Manual follow-ups"}</li>
              </ul>
              <BookDemoButton
                className="mt-6 rounded-md bg-[var(--primary)] px-4 py-2 text-center text-sm font-medium text-white" placement="pricing-plan"
              >
                {plan.is_custom ? "Contact sales" : "Book a demo"}
              </BookDemoButton>
            </div>
          ))}
        </div>
      </main>
      <DemoRequestDialog scopeClassName="mk" />
    </div>
  );
}
