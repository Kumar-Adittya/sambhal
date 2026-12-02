import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Terms of service · Sambhaal",
  description: "The terms for using Sambhaal, the property dealer software.",
  alternates: { canonical: "/terms" },
};

export default function TermsPage() {
  return (
    <div className="mx-auto max-w-3xl px-5 py-12">
      <Link href="/" className="text-sm text-[var(--primary)]">
        ← Sambhaal
      </Link>
      <h1 className="mt-4 font-display text-3xl">Terms of service</h1>
      <div className="prose mt-6 space-y-3 text-sm text-[var(--muted-foreground)]">
        <p>
          Sambhaal provides multi-tenant property dealer software. Each agency account is isolated by
          account_id. Paid features activate only after verified payment with Razorpay (or signed
          demo verification in test environments).
        </p>
        <p>
          You are responsible for lawful use of WhatsApp messaging, portal listings, and customer
          data. Subscriptions renew according to the selected billing cycle unless cancelled.
        </p>
        <p>Contact support for enterprise agreements and custom integrations.</p>
      </div>
    </div>
  );
}
