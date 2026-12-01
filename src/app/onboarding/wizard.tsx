"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";

type Plan = {
  code: string;
  name: string;
  description: string | null;
  price_inr_monthly: number;
  price_inr_yearly: number;
  is_custom: boolean;
};

const STEPS = [
  "Agency name",
  "Owner name",
  "Mobile",
  "Email",
  "Address",
  "City & state",
  "Logo URL",
  "WhatsApp setup",
  "Microsite slug",
  "Subscription plan",
  "Activate",
];

export function PublicOnboardingWizard({
  initialStep,
  profile,
  slug,
  wa,
  plans,
}: {
  initialStep: number;
  profile: Record<string, string>;
  slug: string;
  wa: { display_number: string; welcome_message: string };
  plans: Plan[];
}) {
  const router = useRouter();
  const [step, setStep] = useState(Math.min(11, Math.max(1, initialStep)));
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [data, setData] = useState<Record<string, string>>({
    ...profile,
    slug,
    display_number: wa.display_number,
    welcome_message: wa.welcome_message,
    plan_code: "growth",
    billing_cycle: "monthly",
  });

  async function save(nextStep: number, complete = false) {
    setPending(true);
    setMessage(null);
    try {
      const res = await fetch("/api/onboarding/public", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          step: nextStep,
          complete,
          slug: data.slug,
          profile: {
            business_name: data.business_name,
            owner_name: data.owner_name,
            mobile: data.mobile,
            email: data.email,
            business_address: data.business_address,
            city: data.city,
            state: data.state,
            logo_url: data.logo_url,
          },
          wa: {
            display_number: data.display_number,
            welcome_message: data.welcome_message,
          },
        }),
      });
      const json = await res.json();
      if (!res.ok || json.ok === false) {
        setMessage(json.error || "Save failed");
        return false;
      }
      setStep(nextStep);
      router.refresh();
      return true;
    } finally {
      setPending(false);
    }
  }

  async function checkout() {
    setPending(true);
    setMessage(null);
    try {
      await save(10);
      const res = await fetch("/api/onboarding/public", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "start_checkout",
          plan_code: data.plan_code || "growth",
          billing_cycle: data.billing_cycle === "yearly" ? "yearly" : "monthly",
        }),
      });
      const json = await res.json();
      if (!json.ok) {
        setMessage(json.error || "Checkout failed");
        return;
      }
      const params = new URLSearchParams({
        order_id: json.order_id,
        payment_id: json.payment_id,
        verification_token: json.verification_token,
        amount: String(json.amount_inr),
        demo: String(json.demo),
        key_id: json.key_id || "",
      });
      sessionStorage.setItem("sambhal_checkout", JSON.stringify(json));
      router.push(`/billing/checkout-demo?${params.toString()}`);
    } finally {
      setPending(false);
    }
  }

  const input = (key: string, label: string) => (
    <label className="block space-y-1 text-sm">
      <span>{label}</span>
      <input
        value={data[key] || ""}
        onChange={(e) => setData((d) => ({ ...d, [key]: e.target.value }))}
        className="w-full rounded-md border border-[var(--border)] px-3 py-2"
      />
    </label>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1">
        {STEPS.map((label, i) => (
          <span
            key={label}
            className={`rounded px-2 py-0.5 text-[10px] ${
              i + 1 === step
                ? "bg-[var(--brand-soft)] text-[var(--primary)]"
                : "bg-[var(--muted)] text-[var(--muted-foreground)]"
            }`}
          >
            {i + 1}. {label}
          </span>
        ))}
      </div>

      {step === 1 && input("business_name", "Agency name")}
      {step === 2 && input("owner_name", "Dealer / owner name")}
      {step === 3 && input("mobile", "Mobile number")}
      {step === 4 && input("email", "Email")}
      {step === 5 && input("business_address", "Business address")}
      {step === 6 && (
        <div className="grid gap-3 sm:grid-cols-2">
          {input("city", "City")}
          {input("state", "State")}
        </div>
      )}
      {step === 7 && input("logo_url", "Agency logo URL")}
      {step === 8 && (
        <div className="space-y-3">
          {input("display_number", "WhatsApp display number")}
          {input("welcome_message", "Welcome message")}
        </div>
      )}
      {step === 9 && input("slug", "Microsite slug")}
      {step === 10 && (
        <div className="space-y-3">
          <div className="grid gap-2">
            {plans
              .filter((p) => !p.is_custom)
              .map((p) => (
                <label
                  key={p.code}
                  className={`flex cursor-pointer items-start gap-3 rounded-lg border px-3 py-2 ${
                    data.plan_code === p.code
                      ? "border-[var(--primary)] bg-[var(--brand-soft)]"
                      : "border-[var(--border)]"
                  }`}
                >
                  <input
                    type="radio"
                    name="plan"
                    checked={data.plan_code === p.code}
                    onChange={() => setData((d) => ({ ...d, plan_code: p.code }))}
                  />
                  <span>
                    <span className="font-medium">{p.name}</span>
                    <span className="block text-xs text-[var(--muted-foreground)]">
                      ₹{p.price_inr_monthly.toLocaleString("en-IN")}/mo · {p.description}
                    </span>
                  </span>
                </label>
              ))}
          </div>
          <select
            value={data.billing_cycle || "monthly"}
            onChange={(e) => setData((d) => ({ ...d, billing_cycle: e.target.value }))}
            className="w-full rounded-md border border-[var(--border)] px-3 py-2 text-sm"
          >
            <option value="monthly">Monthly</option>
            <option value="yearly">Yearly</option>
          </select>
        </div>
      )}
      {step === 11 && (
        <div className="space-y-2 text-sm">
          <p>Ready to activate. Payment is verified server-side — redirects alone never unlock a plan.</p>
          <p className="text-[var(--muted-foreground)]">
            Selected: {data.plan_code} · {data.billing_cycle}
          </p>
        </div>
      )}

      {message && <p className="text-sm text-red-600">{message}</p>}

      <div className="flex flex-wrap gap-2">
        {step > 1 && (
          <Button variant="secondary" disabled={pending} onClick={() => setStep(step - 1)}>
            Back
          </Button>
        )}
        {step < 10 && (
          <Button disabled={pending} onClick={() => save(step + 1)}>
            Continue
          </Button>
        )}
        {step === 10 && (
          <Button disabled={pending} onClick={() => save(11)}>
            Review activation
          </Button>
        )}
        {step === 11 && (
          <Button disabled={pending} onClick={checkout}>
            Pay & activate
          </Button>
        )}
      </div>
    </div>
  );
}
