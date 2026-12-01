"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";

export function BillingActions({
  plans,
  currentPlan,
}: {
  plans: { code: string; name: string; price_inr_monthly: number; is_custom: boolean }[];
  currentPlan: string;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [planCode, setPlanCode] = useState(currentPlan);
  const [message, setMessage] = useState<string | null>(null);

  async function changePlan() {
    setPending(true);
    setMessage(null);
    try {
      const res = await fetch("/api/billing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "change_plan", plan_code: planCode }),
      });
      const data = await res.json();
      if (!data.ok) {
        setMessage(data.error || "Change failed");
        return;
      }
      if (data.unchanged) {
        setMessage("Already on this plan");
        return;
      }
      const params = new URLSearchParams({
        order_id: data.order_id,
        payment_id: data.payment_id,
        verification_token: data.verification_token,
        amount: String(data.amount_inr),
        demo: String(data.demo),
      });
      router.push(`/billing/checkout-demo?${params.toString()}`);
    } finally {
      setPending(false);
    }
  }

  async function cancel() {
    setPending(true);
    try {
      await fetch("/api/billing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "cancel", at_period_end: true }),
      });
      setMessage("Cancellation scheduled at period end");
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-3 border-t border-[var(--border)] pt-3">
      <label className="block space-y-1 text-sm">
        <span>Upgrade / downgrade</span>
        <select
          value={planCode}
          onChange={(e) => setPlanCode(e.target.value)}
          className="w-full rounded-md border border-[var(--border)] px-3 py-2"
        >
          {plans
            .filter((p) => !p.is_custom)
            .map((p) => (
              <option key={p.code} value={p.code}>
                {p.name} · ₹{p.price_inr_monthly}/mo
              </option>
            ))}
        </select>
      </label>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" disabled={pending} onClick={changePlan}>
          Change plan
        </Button>
        <Button size="sm" variant="secondary" disabled={pending} onClick={cancel}>
          Cancel at period end
        </Button>
      </div>
      {message && <p className="text-xs text-[var(--muted-foreground)]">{message}</p>}
      <p className="text-[10px] text-[var(--muted-foreground)]">
        Downgrades never delete existing listings or CRM data — new creates are limited until you
        upgrade again.
      </p>
    </div>
  );
}
