import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireSuperAdmin } from "@/lib/auth";
import { ensureSeeded, sql } from "@/lib/db";
import { getEffectiveFeatures } from "@/lib/billing/feature-governance";
import { TenantEntitlementsPanel } from "./entitlements-panel";

export default async function AdminEntitlementsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await ensureSeeded();
  await requireSuperAdmin();
  const sp = await searchParams;
  const accountId = typeof sp.account_id === "string" ? sp.account_id : "";

  const tenants = await sql<{
    id: string;
    slug: string;
    product_name: string;
    subscription_plan: string | null;
    subscription_status: string | null;
    status: string;
    business_name: string | null;
  }>(
    `select a.id, a.slug, a.product_name, a.subscription_plan, a.subscription_status, a.status,
            dp.business_name
     from accounts a
     left join dealer_profiles dp on dp.account_id=a.id
     where a.slug <> 'sambhal-admin'
     order by coalesce(dp.business_name, a.slug)`,
  );

  const selected = accountId
    ? tenants.find((t) => t.id === accountId) || null
    : tenants.find((t) => t.slug === "aura-estates") || tenants[0] || null;

  const features = selected ? await getEffectiveFeatures(selected.id) : null;

  return (
    <div className="space-y-6 animate-rise">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl">Tenant feature entitlements</h1>
          <p className="text-muted-foreground">
            Override plan defaults per dealer. Inherit, enable, disable, or set custom limits —
            including temporary access with expiry.
          </p>
        </div>
        <Link href="/admin/subscriptions" className="text-sm text-primary underline">
          Subscription requests
        </Link>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Dealer account</CardTitle>
        </CardHeader>
        <CardContent>
          <form method="get" className="flex flex-wrap gap-2">
            <select
              name="account_id"
              defaultValue={selected?.id || ""}
              className="h-10 min-w-[260px] rounded-md border border-border px-3 text-sm"
            >
              {tenants.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.business_name || t.product_name || t.slug} ({t.slug})
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="h-10 rounded-md bg-primary px-3 text-sm text-primary-foreground"
            >
              Open
            </button>
          </form>
          {selected ? (
            <div className="mt-3 flex flex-wrap gap-2 text-sm">
              <Badge tone="brand">{selected.subscription_plan || "no plan"}</Badge>
              <Badge tone="outline">{selected.subscription_status || selected.status}</Badge>
              {features ? <Badge tone="success">{features.lifecycle}</Badge> : null}
            </div>
          ) : null}
        </CardContent>
      </Card>

      {selected && features ? (
        <TenantEntitlementsPanel
          accountId={selected.id}
          planCode={features.planCode}
          rows={(features.rows || []).map((r) => ({
            feature_key: r.feature_key,
            plan_default: r.plan_default,
            override_mode: r.override_mode,
            effective: r.effective,
            source: r.source,
            expires_at: r.expires_at,
          }))}
        />
      ) : null}
    </div>
  );
}
