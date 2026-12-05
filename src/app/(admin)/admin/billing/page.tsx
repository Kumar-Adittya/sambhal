import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ensureSeeded } from "@/lib/db";
import { requireSuperAdmin } from "@/lib/auth";
import {
  getBillingAdminOverview,
  listAllPlansAdmin,
  listSubscribers,
} from "@/lib/billing/admin";
import { formatDateTime } from "@/lib/utils";
import { AdminBillingActions } from "./admin-billing-actions";
import { ApiForm } from "@/components/portal/forms";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default async function AdminBillingPage() {
  await ensureSeeded();
  await requireSuperAdmin();
  const [overview, plans, subscribers] = await Promise.all([
    getBillingAdminOverview(),
    listAllPlansAdmin(),
    listSubscribers(100),
  ]);

  return (
    <div className="space-y-6 animate-rise">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl">Billing console</h1>
          <p className="text-[var(--muted-foreground)]">
            Plans, subscribers, MRR/ARR, coupons, and manual adjustments.
          </p>
        </div>
        <div className="flex flex-wrap gap-3 text-sm">
          <Link href="/admin/subscriptions" className="text-[var(--primary)] underline">
            Subscription requests
          </Link>
          <Link href="/admin/entitlements" className="text-[var(--primary)] underline">
            Entitlements
          </Link>
          <Link href="/admin" className="text-[var(--primary)] underline">
            ← Accounts
          </Link>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {[
          ["Active subs", overview.active_subscriptions],
          ["Past due", overview.past_due],
          ["Expired/cancelled", overview.expired_or_cancelled],
          ["Failed (30d)", overview.failed_payments_30d],
          ["MRR", `₹${Math.round(overview.mrr).toLocaleString("en-IN")}`],
        ].map(([label, value]) => (
          <Card key={String(label)}>
            <CardContent className="p-4">
              <p className="text-xs text-[var(--muted-foreground)]">{label}</p>
              <p className="mt-1 text-xl font-semibold">{value}</p>
            </CardContent>
          </Card>
        ))}
      </div>
      <p className="text-sm text-[var(--muted-foreground)]">
        ARR ≈ ₹{Math.round(overview.arr).toLocaleString("en-IN")} (MRR × 12, excluding demo
        subscriptions).
      </p>

      <Card>
        <CardHeader>
          <CardTitle>Subscription plans</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {plans.map((plan) => (
            <div
              key={plan.id}
              className="rounded-lg border border-[var(--border)] p-3 text-sm"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold">
                  {plan.name}{" "}
                  <span className="text-[var(--muted-foreground)]">({plan.code})</span>
                </p>
                <Badge tone={plan.active ? "success" : "warning"}>
                  {plan.active ? "active" : "inactive"}
                </Badge>
              </div>
              <p className="mt-1 text-[var(--muted-foreground)]">{plan.description}</p>
              <p className="mt-2">
                ₹{Number(plan.price_inr_monthly).toLocaleString("en-IN")}/mo · ₹
                {Number(plan.price_inr_yearly).toLocaleString("en-IN")}/yr
              </p>
              <AdminBillingActions plan={plan} />
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Subscribers</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {subscribers.map((s) => (
            <div
              key={String(s.id)}
              className="flex flex-wrap items-center justify-between gap-2 rounded border border-[var(--border)] px-3 py-2 text-sm"
            >
              <div>
                <p className="font-medium">
                  {String(s.business_name || s.slug)} · {String(s.plan_code)}
                </p>
                <p className="text-xs text-[var(--muted-foreground)]">
                  {String(s.status)} · {formatDateTime(String(s.created_at))}
                  {s.is_demo ? " · demo" : ""}
                </p>
              </div>
              <AdminBillingActions
                subscriber={{
                  account_id: String(s.account_id),
                  plan_code: String(s.plan_code),
                  status: String(s.status),
                }}
              />
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Communication wallet</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-[var(--muted-foreground)]">
            Prepaid messaging credits are admin-managed for launch. Razorpay self-serve top-up is
            deferred. Use the dedicated console for search, history, filters, and CSV export.
          </p>
          <Link href="/admin/communications-wallet" className="text-sm text-[var(--primary)] underline">
            Open communication credits console →
          </Link>
          <ApiForm
            action="/api/admin/communications/wallet"
            submitLabel="Quick adjust"
            className="grid gap-3 sm:grid-cols-2"
          >
            <div className="space-y-1.5">
              <Label htmlFor="account_slug">Account slug</Label>
              <Input id="account_slug" name="account_slug" placeholder="aura-estates" required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="amount_inr">Amount (INR)</Label>
              <Input id="amount_inr" name="amount_inr" type="number" step="0.01" required />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="wallet_reason">Reason</Label>
              <Input id="wallet_reason" name="reason" required />
            </div>
            <div className="flex items-center gap-2 sm:col-span-2">
              <input id="confirm_billing" name="confirm" type="checkbox" value="true" required />
              <Label htmlFor="confirm_billing">Confirm admin credit adjustment</Label>
            </div>
          </ApiForm>
        </CardContent>
      </Card>
    </div>
  );
}
