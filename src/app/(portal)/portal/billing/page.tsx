import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ensureSeeded } from "@/lib/db";
import { getDealerContext } from "@/lib/session";
import {
  getAccountEntitlements,
  getUsageSnapshot,
} from "@/lib/billing/entitlements";
import { getTenantEntitlements } from "@/lib/billing/tenant-entitlements";
import { listDealerSubscriptionRequests } from "@/lib/billing/subscription-requests";
import {
  getActiveSubscription,
  listInvoices,
  listPayments,
} from "@/lib/billing/subscriptions";
import { listPublicPlans, getPlanFeatures } from "@/lib/billing/plans";
import { formatDateTime } from "@/lib/utils";
import { BillingActions } from "./billing-actions";
import { SubscriptionRequestForm } from "./subscription-request-form";
import { SettingsShortcut } from "@/components/settings/settings-shortcut";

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
  const [subscription, payments, invoices, entitlements, tenant, usage, plans, requests] =
    await Promise.all([
      getActiveSubscription(account.id),
      listPayments(account.id, 30),
      listInvoices(account.id, 30),
      getAccountEntitlements(account.id),
      getTenantEntitlements(account.id),
      getUsageSnapshot(account.id),
      listPublicPlans(),
      listDealerSubscriptionRequests(account.id),
    ]);

  const f = tenant.features;
  const plansDetailed = await Promise.all(
    plans.map(async (p) => ({ ...p, features: await getPlanFeatures(p.id) })),
  );

  return (
    <div className="space-y-6 animate-rise">
      <div className="flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 className="font-display text-3xl">Billing</h1>
          <p className="text-[var(--muted-foreground)]">
          Plan comparison, manual subscription requests, usage, and invoices. Requests never
          auto-activate features.
        </p>
      </div>
      <SettingsShortcut section="billing" label="Billing settings" />
      </div>

      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <CardTitle>Subscription status</CardTitle>
          <Badge
            tone={
              tenant.lifecycle === "active" || tenant.lifecycle === "trialing"
                ? "success"
                : tenant.lifecycle === "expiring_soon"
                  ? "warning"
                  : "danger"
            }
          >
            {tenant.lifecycle}
          </Badge>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          Effective plan <span className="font-medium text-foreground">{tenant.planCode}</span>
          {tenant.currentPeriodEnd
            ? ` · expires ${formatDateTime(tenant.currentPeriodEnd)}`
            : ""}
          . Expired/suspended accounts keep existing data; gated creates stay blocked until
          reactivation.
        </CardContent>
      </Card>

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
            <UsageBar
              label="Properties"
              used={usage.properties}
              max={Number(f.max_listings || 0)}
            />
            <UsageBar label="Agents" used={usage.agents} max={Number(f.max_agents || 0)} />
            <UsageBar
              label="WhatsApp messages"
              used={usage.whatsapp_messages}
              max={Number(f.max_messages_per_month || 0)}
            />
            <UsageBar
              label="Campaigns (month)"
              used={usage.campaigns}
              max={Number(f.max_campaigns_per_month || 0)}
            />
            <UsageBar
              label="Portal integrations"
              used={usage.portal_integrations}
              max={f.portal_integrations ? 10 : 0}
            />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Compare plans</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead>
                <tr className="border-b border-border text-muted-foreground">
                  <th className="py-2 pr-3 font-medium">Plan</th>
                  <th className="py-2 pr-3 font-medium">Price</th>
                  <th className="py-2 pr-3 font-medium">Listings</th>
                  <th className="py-2 pr-3 font-medium">Agents</th>
                  <th className="py-2 pr-3 font-medium">WhatsApp</th>
                  <th className="py-2 pr-3 font-medium">CSV</th>
                  <th className="py-2 font-medium">Multi-brand</th>
                </tr>
              </thead>
              <tbody>
                {plansDetailed.map((p) => (
                  <tr key={p.id} className="border-b border-border/70">
                    <td className="py-2 pr-3 font-medium">
                      {p.name}
                      {p.code === tenant.planCode ? " · current" : ""}
                    </td>
                    <td className="py-2 pr-3">
                      {p.is_custom
                        ? "Custom"
                        : `₹${Number(p.price_inr_monthly).toLocaleString("en-IN")}/mo`}
                    </td>
                    <td className="py-2 pr-3">{p.features.max_listings}</td>
                    <td className="py-2 pr-3">{p.features.max_agents}</td>
                    <td className="py-2 pr-3">{p.features.whatsapp_inbox ? "Yes" : "—"}</td>
                    <td className="py-2 pr-3">{p.features.csv_import ? "Yes" : "—"}</td>
                    <td className="py-2">{p.features.multi_brand ? p.features.max_brands : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Manual subscription request</CardTitle>
        </CardHeader>
        <CardContent>
          <SubscriptionRequestForm
            currentPlan={tenant.planCode}
            plans={plans.map((p) => ({
              code: p.code,
              name: p.name,
              price_inr_monthly: Number(p.price_inr_monthly),
              price_inr_yearly: Number(p.price_inr_yearly),
              is_custom: p.is_custom,
              description: p.description,
            }))}
            requests={requests.map((r) => ({
              id: String(r.id),
              requested_plan_code: String(r.requested_plan_code),
              request_type: String(r.request_type),
              status: String(r.status),
              payment_reference: r.payment_reference ? String(r.payment_reference) : null,
              created_at: String(r.created_at),
              admin_remarks: r.admin_remarks ? String(r.admin_remarks) : null,
            }))}
          />
        </CardContent>
      </Card>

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
