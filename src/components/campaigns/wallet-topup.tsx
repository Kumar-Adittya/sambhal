"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useRouter } from "next/navigation";
import { isCommunicationsWalletTopupEnabledClient } from "@/lib/communications/wallet-topup-client";

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

const ADMIN_MANAGED_MESSAGE =
  "Communication credit recharge is currently managed by Sambhal Admin. Please contact your account administrator to request additional credits.";

async function loadRazorpay() {
  if (window.Razorpay) return true;
  await new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("razorpay_script"));
    document.body.appendChild(script);
  });
  return Boolean(window.Razorpay);
}

/** Shown when dealer self-serve Razorpay top-up is deferred. */
export function AdminManagedCreditsNotice() {
  return (
    <div className="rounded-md border border-[var(--border)] bg-[var(--muted)]/40 p-3 text-sm">
      <p className="font-medium text-[var(--foreground)]">Credits managed by Sambhal Admin</p>
      <p className="mt-1 text-[var(--muted-foreground)]">{ADMIN_MANAGED_MESSAGE}</p>
    </div>
  );
}

/**
 * Razorpay Checkout for wallet top-up. Isolated for future reactivation via
 * COMMUNICATIONS_WALLET_TOPUP_ENABLED=1. Default UI is admin-managed notice.
 */
export function WalletTopupForm() {
  const enabled = isCommunicationsWalletTopupEnabledClient();
  const router = useRouter();
  const [amount, setAmount] = useState("500");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  if (!enabled) {
    return <AdminManagedCreditsNotice />;
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    setError(null);
    setOk(null);
    try {
      const createRes = await fetch("/api/communications/wallet/topup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount_inr: Number(amount) }),
      });
      const created = await createRes.json();
      if (!createRes.ok) {
        setError(created.message || created.error || "Could not create order");
        return;
      }
      if (created.demo) {
        setOk("Demo order created. Use admin credits in non-demo environments.");
        router.refresh();
        return;
      }
      await loadRazorpay();
      if (!window.Razorpay) {
        setError("Razorpay Checkout failed to load");
        return;
      }
      const rzp = new window.Razorpay({
        key: created.key_id,
        amount: created.amount_paise,
        currency: created.currency || "INR",
        order_id: created.order_id,
        name: "Sambhaal",
        description: "Communication wallet top-up",
        handler: async (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          const verifyRes = await fetch("/api/communications/wallet/topup", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "verify",
              order_id: response.razorpay_order_id,
              payment_id: response.razorpay_payment_id,
              signature: response.razorpay_signature,
            }),
          });
          const verified = await verifyRes.json();
          if (!verifyRes.ok) {
            setError(verified.error || "Payment verification failed");
            return;
          }
          setOk("Wallet credited.");
          router.refresh();
        },
      });
      rzp.open();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Top-up failed");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <div className="space-y-1.5">
        <Label htmlFor="topup_amount">Amount (INR)</Label>
        <Input
          id="topup_amount"
          type="number"
          min={100}
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          required
        />
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
      {ok && <p className="text-sm text-[var(--primary)]">{ok}</p>}
      <Button type="submit" disabled={pending}>
        {pending ? "Starting…" : "Pay with Razorpay"}
      </Button>
    </form>
  );
}
