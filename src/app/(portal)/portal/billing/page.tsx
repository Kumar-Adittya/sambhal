import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ensureSeeded } from "@/lib/db";
import { getDealerContext } from "@/lib/session";
import {
  getAccountEntitlements,
  getUsageSnapshot,
} from "@/lib/billing/entitlements";
import {
  getActiveSubscription,
  listInvoices,
  listPayments,
} from "@/lib/billing/subscriptions";
import { listPublicPlans } from "@/lib/billing/plans";
import { formatDateTime } from "@/lib/utils";
import { BillingActions } from "./billing-actions";

function UsageBar({ label, used, max }: { label: string; used: number; max: number }) {
  const pct = max > 0 ? Math.min(100, Math.round((used / max) * 100)) : 0;
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-xs">
        <span>{label}</span>
        <span>
          {used}/{max || "∞"}
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded bg-[var(--muted)]">
        <div
          className="h-full bg-[var(--primary)]"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

export default async function PortalBillingPage() {
  await ensureSeeded();
  const { account } = await getDealerContext();
  const [subscription, payments, invoices, entitlements, usage, plans] =
    await Promise.all([
      getActiveSubscription(account.id),
      listPayments(account.id, 30),
      listInvoices(account.id, 30),
      getAccountEntitlements(account.id),
      getUsageSnapshot(account.id),
      listPublicPlans(),
    ]);

  const f = entitlements.features;

  return (
    <div className="space-y-6 animate-rise">
      <div>
        <h1 className="font-display text-3xl">Billing</h1>
        <p className="text-[var(--muted-foreground)]">
          Plan, usage, invoices, and Razorpay-backed subscription controls.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>Current plan</CardTitle>
            <Badge tone={subscription?.status === "active" ? "success" : "warning"}>
              {subscription?.status || entitlements.status || "none"}
            </Badge>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <p className="text-2xl font-semibold capitalize">
              {subscription?.plan_name || entitlements.planCode}
            </p>
            <p>
              Renewal:{" "}
              {subscription?.current_period_end
                ? formatDateTime(subscription.current_period_end)
                : "—"}
            </p>
            <p>
              Next payment:{" "}
              {subscription?.cancel_at_period_end
                ? "Cancels at period end"
                : subscription?.current_period_end
                  ? formatDateTime(subscription.current_period_end)
                  : "—"}
            </p>
            <p className="text-[var(--muted-foreground)]">
              Cycle: {subscription?.billing_cycle || "—"} · Account plan field:{" "}
              {account.subscription_plan || "—"}
            </p>
            <BillingActions
              plans={plans.map((p) => ({
                code: p.code,
                name: p.name,
                price_inr_monthly: Number(p.price_inr_monthly),
                is_custom: p.is_custom,
              }))}
              currentPlan={subscription?.plan_code || entitlements.planCode}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Usage</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <UsageBar label="Properties" used={usage.properties} max={f.max_listings} />
            <UsageBar label="Agents" used={usage.agents} max={f.max_agents} />
            <UsageBar
              label="WhatsApp messages"
              used={usage.whatsapp_messages}
              max={f.max_messages_per_month}
            />
            <UsageBar
              label="Campaigns (month)"
              used={usage.campaigns}
              max={f.max_campaigns_per_month}
            />
            <UsageBar
              label="Portal integrations"
              used={usage.portal_integrations}
              max={f.portal_integrations ? 10 : 0}
            />
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Payment history</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {payments.length === 0 && (
              <p className="text-[var(--muted-foreground)]">No payments yet.</p>
            )}
            {payments.map((p) => (
              <div
                key={String(p.id)}
                className="flex justify-between gap-2 rounded border border-[var(--border)] px-3 py-2"
              >
                <div>
                  <p className="font-medium">
                    ₹{Number(p.amount_inr).toLocaleString("en-IN")} · {String(p.status)}
                  </p>
                  <p className="text-xs text-[var(--muted-foreground)]">
                    {formatDateTime(String(p.created_at))}
                    {p.demo ? " · demo" : ""}
                  </p>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Invoices</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {invoices.length === 0 && (
              <p className="text-[var(--muted-foreground)]">No invoices yet.</p>
            )}
            {invoices.map((inv) => (
              <div
                key={String(inv.id)}
                className="flex items-center justify-between gap-2 rounded border border-[var(--border)] px-3 py-2"
              >
                <div>
                  <p className="font-medium">{String(inv.invoice_number)}</p>
                  <p className="text-xs text-[var(--muted-foreground)]">
                    ₹{Number(inv.amount_inr).toLocaleString("en-IN")} · {String(inv.status)}
                  </p>
                </div>
                <Link
                  href={`/api/billing/invoices/${inv.id}`}
                  className="text-xs text-[var(--primary)] underline"
                >
                  Download
                </Link>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
