import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ListFilters, ListPagination } from "@/components/portal/list-toolbar";
import { CreateTenantForm } from "@/components/admin/create-tenant-form";
import { OpenTenantPortal } from "@/components/admin/open-tenant-portal";
import { ensureSeeded, sql } from "@/lib/db";
import { getSuperAdminPortalAnalytics } from "@/lib/integrations/portals/admin-analytics";
import { matchesQuery, paginate, parsePage, spGet } from "@/lib/list-query";
import { sourceLabel } from "@/lib/ui-format";
import { formatDate } from "@/lib/utils";

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await ensureSeeded();
  const sp = await searchParams;
  const q = spGet(sp, "q");
  const status = spGet(sp, "status", "all");
  const demo = spGet(sp, "demo", "all");
  const { page, pageSize } = parsePage(sp);
  const portalAnalytics = await getSuperAdminPortalAnalytics();

  const accounts = await sql<{
    id: string;
    slug: string;
    status: string;
    is_demo: boolean;
    owner_email: string | null;
    business_name: string | null;
    city: string | null;
    listing_count: number;
    lead_count: number;
    created_at: string;
  }>(
    `select a.id, a.slug, a.status, a.is_demo, a.owner_email, a.created_at,
            p.business_name, p.city,
            (select count(*)::int from listings l where l.account_id=a.id) as listing_count,
            (select count(*)::int from leads ld where ld.account_id=a.id) as lead_count
     from accounts a
     left join dealer_profiles p on p.account_id = a.id
     order by a.created_at desc`,
  );

  const totals = await sql<{
    accounts: number;
    listings: number;
    leads: number;
    visits: number;
  }>(
    `select
      (select count(*)::int from accounts) as accounts,
      (select count(*)::int from listings) as listings,
      (select count(*)::int from leads) as leads,
      (select count(*)::int from visits) as visits`,
  );
  const t = totals[0];

  const filtered = accounts.filter((a) => {
    if (status !== "all" && a.status !== status) return false;
    if (demo === "demo" && !a.is_demo) return false;
    if (demo === "live" && a.is_demo) return false;
    return matchesQuery([a.business_name, a.slug, a.city, a.owner_email], q);
  });
  const pageData = paginate(filtered, page, pageSize);

  return (
    <div className="space-y-6 animate-rise">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl text-[var(--foreground)]">Super admin</h1>
          <p className="text-[var(--muted-foreground)]">All dealer accounts on this Sambhaal instance.</p>
        </div>
        <div className="flex flex-wrap gap-3 text-sm">
          <Link href="/admin/demo-requests" className="text-[var(--primary)] underline">
            Demo requests
          </Link>
          <Link href="/admin/subscriptions" className="text-[var(--primary)] underline">
            Subscription requests
          </Link>
          <Link href="/admin/entitlements" className="text-[var(--primary)] underline">
            Entitlements
          </Link>
          <Link href="/admin/access" className="text-[var(--primary)] underline">
            Module access
          </Link>
          <Link href="/admin/communications/meta" className="text-[var(--primary)] underline">
            Meta platform
          </Link>
          <Link href="/admin/whatsapp" className="text-[var(--primary)] underline">
            WhatsApp health
          </Link>
          <Link href="/admin/communications-wallet" className="text-[var(--primary)] underline">
            Comm wallet
          </Link>
          <Link href="/admin/communications-pricing" className="text-[var(--primary)] underline">
            Comm pricing
          </Link>
          <Link href="/admin/billing" className="text-[var(--primary)] underline">
            Billing console →
          </Link>
        </div>
      </div>

      <div className="kpi-grid">
        {[
          ["Accounts", t?.accounts ?? 0],
          ["Listings", t?.listings ?? 0],
          ["Leads", t?.leads ?? 0],
          ["Visits", t?.visits ?? 0],
        ].map(([label, value]) => (
          <Card key={String(label)}>
            <CardContent className="p-4">
              <p className="text-xs font-medium text-[var(--muted-foreground)]">{label}</p>
              <p className="mt-2 font-display text-2xl">{value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div>
        <h2 className="mb-3 text-lg font-semibold">Portal integrations (cross-tenant)</h2>
        <div className="kpi-grid">
          {[
            ["Dealers using integrations", portalAnalytics.summary.dealers_using_integrations],
            ["Total publications", portalAnalytics.summary.total_publications],
            ["Live published", portalAnalytics.summary.published_live],
            ["Demo simulated", portalAnalytics.summary.demo_simulated],
            ["Portal enquiries", portalAnalytics.summary.portal_enquiries],
            ["Failed integration jobs", portalAnalytics.summary.failed_integrations],
          ].map(([label, value]) => (
            <Card key={String(label)}>
              <CardContent className="p-4">
                <p className="text-xs font-medium text-muted-foreground">{label}</p>
                <p className="mt-2 text-2xl font-semibold tabular">{value}</p>
              </CardContent>
            </Card>
          ))}
        </div>
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Portal connection counts</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              {portalAnalytics.connection_counts.length === 0 ? (
                <p className="text-muted-foreground">No portal connections yet.</p>
              ) : (
                portalAnalytics.connection_counts.map((c) => (
                  <div key={c.portal_code} className="flex justify-between gap-2">
                    <span>{sourceLabel(c.portal_code)}</span>
                    <span className="tabular text-muted-foreground">
                      {c.total} · demo {c.demo} · errors {c.error}
                    </span>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Integration adoption by dealer</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              {portalAnalytics.adoption_by_dealer.length === 0 ? (
                <p className="text-muted-foreground">No dealers have portal rows.</p>
              ) : (
                portalAnalytics.adoption_by_dealer.slice(0, 8).map((d) => (
                  <div key={d.account_id} className="flex justify-between gap-2">
                    <span className="truncate">{d.business_name || d.slug}</span>
                    <span className="tabular text-muted-foreground">
                      {d.portals} portals · {d.enquiries} enq · {d.failed} failed
                    </span>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <ListFilters
        action="/admin"
        searchParams={sp}
        searchPlaceholder="Search dealer, slug, city, email"
        filters={[
          {
            name: "status",
            label: "Status",
            options: [
              { value: "all", label: "All statuses" },
              { value: "active", label: "Active" },
              { value: "onboarding", label: "Onboarding" },
              { value: "suspended", label: "Suspended" },
              { value: "demo", label: "Demo status" },
            ],
          },
          {
            name: "demo",
            label: "Account type",
            options: [
              { value: "all", label: "All accounts" },
              { value: "demo", label: "Demo only" },
              { value: "live", label: "Non-demo" },
            ],
          },
        ]}
      />

      <CreateTenantForm />

      <Card>
        <CardHeader>
          <CardTitle>
            Dealers · {filtered.length} of {accounts.length}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {filtered.length === 0 ? (
            <p className="text-sm text-[var(--muted-foreground)]">No accounts match.</p>
          ) : (
            <>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Dealer</th>
                      <th>Status</th>
                      <th>Listings</th>
                      <th>Leads</th>
                      <th>Created</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {pageData.rows.map((a) => (
                      <tr key={a.id}>
                        <td>
                          <p className="font-medium">{a.business_name || a.slug}</p>
                          <p className="text-xs text-[var(--muted-foreground)]">
                            {a.slug}
                            {a.city ? ` · ${a.city}` : ""}
                            {a.is_demo ? " · demo" : ""}
                          </p>
                        </td>
                        <td>
                          <Badge tone={a.status === "active" ? "success" : "warning"}>
                            {a.status}
                          </Badge>
                        </td>
                        <td>{a.listing_count}</td>
                        <td>{a.lead_count}</td>
                        <td>{formatDate(a.created_at)}</td>
                        <td className="space-x-2 whitespace-nowrap text-sm">
                          <Link
                            href={`/site/${a.slug}`}
                            className="text-[var(--primary)] underline"
                            target="_blank"
                          >
                            Site
                          </Link>
                          <OpenTenantPortal slug={a.slug} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <ListPagination
                pathname="/admin"
                searchParams={sp}
                page={pageData.page}
                totalPages={pageData.totalPages}
                total={pageData.total}
                from={pageData.from}
                to={pageData.to}
              />
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
