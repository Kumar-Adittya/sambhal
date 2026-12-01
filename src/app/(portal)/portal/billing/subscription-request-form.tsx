"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Plan = {
  code: string;
  name: string;
  price_inr_monthly: number;
  price_inr_yearly: number;
  is_custom: boolean;
  description: string | null;
};

type RequestRow = {
  id: string;
  requested_plan_code: string;
  request_type: string;
  status: string;
  payment_reference: string | null;
  created_at: string;
  admin_remarks: string | null;
};

export function SubscriptionRequestForm({
  plans,
  currentPlan,
  requests,
}: {
  plans: Plan[];
  currentPlan: string;
  requests: RequestRow[];
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [planCode, setPlanCode] = useState(
    plans.find((p) => p.code !== currentPlan && !p.is_custom)?.code || currentPlan,
  );
  const [cycle, setCycle] = useState<"monthly" | "yearly">("monthly");
  const [paymentRef, setPaymentRef] = useState("");
  const [method, setMethod] = useState("");
  const [notes, setNotes] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setPending(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch("/api/billing/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create",
          plan_code: planCode,
          billing_cycle: cycle,
          payment_reference: paymentRef || null,
          payment_method_hint: method || null,
          dealer_notes: notes || null,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(
          data.error === "open_request_exists"
            ? "You already have an open subscription request."
            : data.error || "Request failed",
        );
        return;
      }
      setMessage(
        "Request submitted. Features will not change until Super Admin approves — this never auto-activates entitlements.",
      );
      setPaymentRef("");
      setNotes("");
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  async function cancel(id: string) {
    setPending(true);
    try {
      await fetch("/api/billing/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "cancel", request_id: id }),
      });
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="req-plan">Requested plan</Label>
          <select
            id="req-plan"
            value={planCode}
            onChange={(e) => setPlanCode(e.target.value)}
            className="flex h-10 w-full rounded-md border border-border bg-card px-3 text-sm"
          >
            {plans.map((p) => (
              <option key={p.code} value={p.code}>
                {p.name}
                {p.is_custom ? " (custom)" : ` · ₹${Number(p.price_inr_monthly)}/mo`}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="req-cycle">Billing cycle</Label>
          <select
            id="req-cycle"
            value={cycle}
            onChange={(e) => setCycle(e.target.value as "monthly" | "yearly")}
            className="flex h-10 w-full rounded-md border border-border bg-card px-3 text-sm"
          >
            <option value="monthly">Monthly</option>
            <option value="yearly">Yearly</option>
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="req-method">Payment method (optional)</Label>
          <select
            id="req-method"
            value={method}
            onChange={(e) => setMethod(e.target.value)}
            className="flex h-10 w-full rounded-md border border-border bg-card px-3 text-sm"
          >
            <option value="">Not specified</option>
            <option value="upi">UPI</option>
            <option value="bank_transfer">Bank Transfer</option>
            <option value="cash">Cash</option>
            <option value="other">Other</option>
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="req-ref">Payment reference (optional)</Label>
          <Input
            id="req-ref"
            value={paymentRef}
            onChange={(e) => setPaymentRef(e.target.value)}
            placeholder="UTR / cheque / receipt no."
          />
        </div>
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="req-notes">Notes</Label>
          <Input
            id="req-notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional context for Super Admin"
          />
        </div>
      </div>
      <Button disabled={pending} onClick={submit}>
        Submit subscription request
      </Button>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {message ? <p className="text-sm text-muted-foreground">{message}</p> : null}

      <div className="space-y-2">
        <p className="text-sm font-medium">Request history</p>
        {requests.length === 0 ? (
          <p className="text-sm text-muted-foreground">No requests yet.</p>
        ) : (
          <ul className="divide-y divide-border rounded-lg border border-border">
            {requests.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
                <div>
                  <p className="font-medium capitalize">
                    {r.request_type} → {r.requested_plan_code}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {r.status}
                    {r.payment_reference ? ` · ref ${r.payment_reference}` : ""}
                    {r.admin_remarks ? ` · ${r.admin_remarks}` : ""}
                  </p>
                </div>
                {["pending", "under_review"].includes(r.status) ? (
                  <Button size="sm" variant="secondary" disabled={pending} onClick={() => cancel(r.id)}>
                    Cancel
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
