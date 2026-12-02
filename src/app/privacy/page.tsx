import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Privacy policy · Sambhaal",
  description: "How Sambhaal stores and protects dealer, CRM and billing data.",
  alternates: { canonical: "/privacy" },
};

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-3xl px-5 py-12">
      <Link href="/" className="text-sm text-[var(--primary)]">
        ← Sambhaal
      </Link>
      <h1 className="mt-4 font-display text-3xl">Privacy policy</h1>
      <div className="mt-6 space-y-3 text-sm text-[var(--muted-foreground)]">
        <p>
          We store dealer account, CRM, and billing records needed to operate Sambhaal. Payment card
          data is handled by Razorpay — Sambhaal stores order/payment identifiers and encrypted
          operational secrets server-side only.
        </p>
        <p>
          Tenant data is scoped by account_id. Super admin access is limited to platform operators.
          Demo accounts contain sample data and are labeled as demo.
        </p>
      </div>
    </div>
  );
}
