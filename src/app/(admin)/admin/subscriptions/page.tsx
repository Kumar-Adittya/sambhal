import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireSuperAdmin } from "@/lib/auth";
import { ensureSeeded } from "@/lib/db";
import { listAdminSubscriptionRequests } from "@/lib/billing/subscription-requests";
import { formatDateTime } from "@/lib/utils";
import { AdminRequestActions } from "./request-actions";

export default async function AdminSubscriptionsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await ensureSeeded();
  await requireSuperAdmin();
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q : "";
  const status = typeof sp.status === "string" ? sp.status : "";
  const plan = typeof sp.plan === "string" ? sp.plan : "";

  const requests = await listAdminSubscriptionRequests({
    q: q || undefined,
    status: status || undefined,
    plan: plan || undefined,
  });

  return (
    <div className="space-y-6 animate-rise">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl">Subscription requests</h1>
          <p className="text-muted-foreground">
            Review dealer requests, record manual payments, approve or reject. Approval is the only
            path that activates plan features.
          </p>
        </div>
        <div className="flex gap-3 text-sm">
          <Link href="/admin/entitlements" className="text-primary underline">
            Tenant entitlements
          </Link>
          <Link href="/admin/billing" className="text-primary underline">
            Billing console
          </Link>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Filters</CardTitle>
        </CardHeader>
        <CardContent>
          <form className="flex flex-wrap gap-2" method="get">
            <input
              name="q"
              defaultValue={q}
              placeholder="Dealer, tenant, email"
              className="h-10 rounded-md border border-border px-3 text-sm"
            />
            <select
              name="status"
              defaultValue={status}
              className="h-10 rounded-md border border-border px-3 text-sm"
            >
              <option value="">All statuses</option>
              {["pending", "under_review", "approved", "rejected", "cancelled"].map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <select
              name="plan"
              defaultValue={plan}
              className="h-10 rounded-md border border-border px-3 text-sm"
            >
              <option value="">All plans</option>
              {["starter", "growth", "business", "enterprise"].map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="h-10 rounded-md bg-primary px-3 text-sm text-primary-foreground"
            >
              Search
            </button>
          </form>
        </CardContent>
      </Card>

      <div className="space-y-3">
        {requests.map((r) => (
          <Card key={String(r.id)}>
            <CardContent className="space-y-3 p-4 text-sm">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-semibold">
                    {String(r.business_name || r.slug)}{" "}
                    <span className="text-muted-foreground">({String(r.slug)})</span>
                  </p>
                  <p className="text-muted-foreground">
                    {String(r.request_type)} → {String(r.requested_plan_code)} · from{" "}
                    {String(r.current_plan_code || "—")} · {String(r.billing_cycle)}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {formatDateTime(String(r.created_at))}
                    {r.payment_reference ? ` · ref ${String(r.payment_reference)}` : ""}
                    {r.payment_method_hint ? ` · ${String(r.payment_method_hint)}` : ""}
                  </p>
                  {r.dealer_notes ? (
                    <p className="mt-1 text-muted-foreground">Dealer: {String(r.dealer_notes)}</p>
                  ) : null}
                </div>
                <Badge
                  tone={
                    r.status === "approved"
                      ? "success"
                      : r.status === "rejected" || r.status === "cancelled"
                        ? "danger"
                        : "warning"
                  }
                >
                  {String(r.status)}
                </Badge>
              </div>
              <AdminRequestActions
                requestId={String(r.id)}
                accountId={String(r.account_id)}
                status={String(r.status)}
                planCode={String(r.requested_plan_code)}
              />
            </CardContent>
          </Card>
        ))}
        {requests.length === 0 ? (
          <p className="text-sm text-muted-foreground">No matching subscription requests.</p>
        ) : null}
      </div>
    </div>
  );
}
