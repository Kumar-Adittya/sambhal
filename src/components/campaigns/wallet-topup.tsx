"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useRouter } from "next/navigation";

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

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

export function WalletTopupForm() {
  const router = useRouter();
  const [amount, setAmount] = useState("500");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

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
      const created = await createRes.json().catch(() => ({}));
      if (!createRes.ok) {
        setError(typeof created.error === "string" ? created.error : "Could not start top-up");
        return;
      }

      if (created.demo) {
        const verifyRes = await fetch("/api/communications/wallet/topup", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "verify",
            order_id: created.order_id,
            payment_id: `pay_demo_${Date.now()}`,
            signature: "demo",
          }),
        });
        // Demo verify may fail signature — show guidance instead of fake success.
        if (!verifyRes.ok) {
          setOk(
            `Demo order ${created.order_id} created for ₹${amount}. Configure Razorpay keys for live checkout, or ask admin to credit the wallet.`,
          );
          return;
        }
        setOk(`Wallet credited (demo).`);
        router.refresh();
        return;
      }

      await loadRazorpay();
      if (!window.Razorpay || !created.key_id) {
        setError("Razorpay checkout is unavailable");
        return;
      }
      const rzp = new window.Razorpay({
        key: created.key_id,
        amount: created.amount_paise,
        currency: created.currency || "INR",
        order_id: created.order_id,
        name: "Sambhal credits",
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
          const verified = await verifyRes.json().catch(() => ({}));
          if (!verifyRes.ok) {
            setError(typeof verified.error === "string" ? verified.error : "Payment verify failed");
            return;
          }
          setOk("Wallet credited successfully.");
          router.refresh();
        },
      });
      rzp.open();
    } catch {
      setError("Network error");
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
          step={100}
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          required
        />
      </div>
      <Button type="submit" disabled={pending}>
        {pending ? "Starting…" : "Add credits"}
      </Button>
      {error && <p className="text-sm text-destructive">{error}</p>}
      {ok && <p className="text-sm text-success">{ok}</p>}
      <p className="text-xs text-[var(--muted-foreground)]">
        Payment success is confirmed on the server. Frontend success alone never credits the wallet.
      </p>
    </form>
  );
}
