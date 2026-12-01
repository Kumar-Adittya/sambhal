import Link from "next/link";

export default async function BillingSuccessPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const verified = sp.verified === "1" || sp.verified === "true";
  const orderId = typeof sp.order_id === "string" ? sp.order_id : "";

  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--background)] px-5">
      <div className="max-w-md rounded-2xl border border-[var(--border)] bg-white p-6 text-center">
        <h1 className="font-display text-3xl">
          {verified ? "Payment verified" : "Payment received"}
        </h1>
        <p className="mt-3 text-sm text-[var(--muted-foreground)]">
          {verified
            ? "Your subscription was activated after server-side signature verification."
            : "If you landed here from a redirect only, wait for webhook verification — we never activate from query parameters alone."}
        </p>
        {orderId && (
          <p className="mt-2 text-xs text-[var(--muted-foreground)]">Order {orderId}</p>
        )}
        <div className="mt-6 flex justify-center gap-3">
          <Link
            href="/portal/billing"
            className="rounded-md bg-[var(--primary)] px-4 py-2 text-sm text-white"
          >
            Billing dashboard
          </Link>
          <Link href="/portal" className="rounded-md border border-[var(--border)] px-4 py-2 text-sm">
            Portal
          </Link>
        </div>
      </div>
    </div>
  );
}
