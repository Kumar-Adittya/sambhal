import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DealerAccessPanel } from "@/components/admin/dealer-access-panel";
import { requireSuperAdmin } from "@/lib/auth";
import { getAccountModuleAccess, listPortalModules } from "@/lib/access/acl";
import { ensureSeeded, sql } from "@/lib/db";

export default async function AdminAccessPage({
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
    business_name: string | null;
  }>(
    `select a.id, a.slug, a.product_name, dp.business_name
     from accounts a
     left join dealer_profiles dp on dp.account_id=a.id
     order by coalesce(dp.business_name, a.slug)`,
  );

  const selected = accountId
    ? tenants.find((t) => t.id === accountId) || null
    : tenants.find((t) => t.slug === "aura-estates") || tenants[0] || null;

  const modules = selected ? await getAccountModuleAccess(selected.id) : null;
  const catalog = listPortalModules();

  return (
    <div className="space-y-6 animate-rise">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl">Module access</h1>
          <p className="text-muted-foreground">
            Grant portal modules to each dealer. Dealers then assign a subset to their agents.
          </p>
        </div>
        <div className="flex gap-3 text-sm">
          <Link href="/admin/entitlements" className="text-primary underline">
            Plan entitlements
          </Link>
          <Link href="/admin" className="text-primary underline">
            Tenants
          </Link>
        </div>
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
        </CardContent>
      </Card>

      {selected && modules ? (
        <DealerAccessPanel
          accountId={selected.id}
          accountLabel={selected.business_name || selected.product_name || selected.slug}
          catalog={catalog}
          initialModules={modules}
        />
      ) : (
        <p className="text-sm text-muted-foreground">Select a dealer to manage module access.</p>
      )}
    </div>
  );
}
