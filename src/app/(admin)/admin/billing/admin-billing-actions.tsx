"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";

export function AdminBillingActions({
  plan,
  subscriber,
}: {
  plan?: {
    id: string;
    price_inr_monthly: number;
    price_inr_yearly: number;
    features: { feature_key: string; feature_value: string; value_type: string }[];
  };
  subscriber?: { account_id: string; plan_code: string; status: string };
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [monthly, setMonthly] = useState(String(plan?.price_inr_monthly ?? ""));
  const [yearly, setYearly] = useState(String(plan?.price_inr_yearly ?? ""));
  const [coupon, setCoupon] = useState("SAVE10");

  async function run(body: Record<string, unknown>) {
    setPending(true);
    try {
      await fetch("/api/admin/billing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  if (plan) {
    return (
      <div className="mt-3 flex flex-wrap items-end gap-2">
        <label className="text-xs">
          Monthly
          <input
            value={monthly}
            onChange={(e) => setMonthly(e.target.value)}
            className="ml-1 w-24 rounded border border-[var(--border)] px-2 py-1"
          />
        </label>
        <label className="text-xs">
          Yearly
          <input
            value={yearly}
            onChange={(e) => setYearly(e.target.value)}
            className="ml-1 w-28 rounded border border-[var(--border)] px-2 py-1"
          />
        </label>
        <Button
          size="sm"
          disabled={pending}
          onClick={() =>
            run({
              action: "update_plan",
              plan_id: plan.id,
              price_inr_monthly: Number(monthly),
              price_inr_yearly: Number(yearly),
            })
          }
        >
          Save pricing
        </Button>
        <Button
          size="sm"
          variant="secondary"
          disabled={pending}
          onClick={() =>
            run({
              action: "upsert_coupon",
              code: coupon,
              percent_off: 10,
              description: "Admin demo coupon",
            })
          }
        >
          Upsert {coupon}
        </Button>
        <input
          value={coupon}
          onChange={(e) => setCoupon(e.target.value)}
          className="w-24 rounded border border-[var(--border)] px-2 py-1 text-xs"
        />
      </div>
    );
  }

  if (subscriber) {
    return (
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="secondary"
          disabled={pending}
          onClick={() =>
            run({
              action: "manual_adjust",
              account_id: subscriber.account_id,
              plan_code: subscriber.plan_code,
              status: "active",
              note: "Manual reactivation",
            })
          }
        >
          Force active
        </Button>
        <Button
          size="sm"
          variant="secondary"
          disabled={pending}
          onClick={() =>
            run({
              action: "suspend",
              account_id: subscriber.account_id,
              reason: "admin_policy",
            })
          }
        >
          Suspend
        </Button>
        <Button
          size="sm"
          variant="secondary"
          disabled={pending}
          onClick={() =>
            run({
              action: "reactivate",
              account_id: subscriber.account_id,
            })
          }
        >
          Reactivate
        </Button>
      </div>
    );
  }

  return null;
}
