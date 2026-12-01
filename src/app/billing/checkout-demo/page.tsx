"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { Button } from "@/components/ui/button";

function CheckoutInner() {
  const sp = useSearchParams();
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const orderId = sp.get("order_id") || "";
  const verificationToken = sp.get("verification_token") || "";
  const amount = sp.get("amount") || "0";
  const demo = sp.get("demo") !== "false";

  async function paySuccess() {
    setPending(true);
    setError(null);
    try {
      const res = await fetch("/api/billing/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          razorpay_order_id: orderId,
          verification_token: verificationToken,
          demo_complete: true,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(data.error || "Verification failed");
        router.push(`/billing/failed?order_id=${encodeURIComponent(orderId)}`);
        return;
      }
      router.push(
        `/billing/success?order_id=${encodeURIComponent(orderId)}&verified=1`,
      );
    } finally {
      setPending(false);
    }
  }

  async function payFail() {
    await fetch("/api/billing", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "mark_failed", order_id: orderId }),
    });
    router.push(`/billing/failed?order_id=${encodeURIComponent(orderId)}`);
  }

  return (
    <div className="mx-auto max-w-md space-y-4 rounded-2xl border border-[var(--border)] bg-white p-6">
      <h1 className="font-display text-2xl">
        {demo ? "Demo Razorpay checkout" : "Razorpay checkout"}
      </h1>
      <p className="text-sm text-[var(--muted-foreground)]">
        Amount ₹{Number(amount).toLocaleString("en-IN")}. Activation only happens after the server
        verifies a signed payment — not from this page URL alone.
      </p>
      <p className="text-xs text-[var(--muted-foreground)]">Order: {orderId}</p>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="flex gap-2">
        <Button disabled={pending || !orderId || !verificationToken} onClick={paySuccess}>
          Simulate successful payment
        </Button>
        <Button variant="secondary" disabled={pending} onClick={payFail}>
          Simulate failure
        </Button>
      </div>
    </div>
  );
}

export default function CheckoutDemoPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--background)] px-5">
      <Suspense fallback={<p>Loading checkout…</p>}>
        <CheckoutInner />
      </Suspense>
    </div>
  );
}
