import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ensureSeeded, sql } from "@/lib/db";
import { formatDate } from "@/lib/utils";

export default async function AdminPage() {
  await ensureSeeded();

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

  return (
    <div className="space-y-6 animate-rise">
      <div>
        <h1 className="font-display text-3xl text-[var(--ink)]">Super admin</h1>
        <p className="text-[var(--muted)]">All dealer accounts on this Sambhal instance.</p>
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
              <p className="text-xs uppercase tracking-wide text-[var(--muted)]">{label}</p>
              <p className="mt-2 font-display text-2xl">{value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Dealers</CardTitle>
        </CardHeader>
        <CardContent>
          {accounts.length === 0 ? (
            <p className="text-sm text-[var(--muted)]">No accounts seeded.</p>
          ) : (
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
                  {accounts.map((a) => (
                    <tr key={a.id}>
                      <td>
                        <p className="font-medium">{a.business_name || a.slug}</p>
                        <p className="text-xs text-[var(--muted)]">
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
                          className="text-[var(--brand)] underline"
                          target="_blank"
                        >
                          Site
                        </Link>
                        <Link href="/portal" className="text-[var(--muted)] underline">
                          Portal
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
