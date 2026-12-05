import Link from "next/link";

export default async function BillingFailedPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const orderId = typeof sp.order_id === "string" ? sp.order_id : "";

  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--background)] px-5">
      <div className="max-w-md rounded-2xl border border-[var(--border)] bg-white p-6 text-center">
        <h1 className="font-display text-3xl">Payment failed</h1>
        <p className="mt-3 text-sm text-[var(--muted-foreground)]">
          No subscription was activated. You can retry checkout from billing or onboarding.
        </p>
        {orderId && (
          <p className="mt-2 text-xs text-[var(--muted-foreground)]">Order {orderId}</p>
        )}
        <div className="mt-6 flex justify-center gap-3">
          <Link
            href="/portal/billing"
            className="rounded-md bg-[var(--primary)] px-4 py-2 text-sm text-white"
          >
            Retry in billing
          </Link>
          <Link href="/?book-demo=billing-failed" className="rounded-md border border-[var(--border)] px-4 py-2 text-sm">
            View plans
          </Link>
        </div>
      </div>
    </div>
  );
}
