import { ensureSeeded, sql } from "@/lib/db";
import { PORTAL_CODES } from "./types";

/**
 * Cross-tenant portal analytics for super admin only.
 * Dealer-scoped pages must never call this without requireSuperAdmin.
 */
export async function getSuperAdminPortalAnalytics() {
  await ensureSeeded();

  const [totals, connections, adoption, failed] = await Promise.all([
    sql<{
      dealers_with_integrations: number;
      total_publications: number;
      published_live: number;
      demo_simulated: number;
      portal_enquiries: number;
      failed_jobs: number;
    }>(
      `select
         (select count(distinct account_id)::int from portal_accounts) as dealers_with_integrations,
         (select count(*)::int from portal_listings where status <> 'draft') as total_publications,
         (select count(*)::int from portal_listings where status = 'published') as published_live,
         (select count(*)::int from portal_listings where status = 'demo_simulated') as demo_simulated,
         (select count(*)::int from leads where source = any($1::text[])) as portal_enquiries,
         (select count(*)::int from portal_publish_jobs where status='failed')
           + (select count(*)::int from portal_webhook_jobs where status='failed') as failed_jobs`,
      [[...PORTAL_CODES]],
    ),
    sql<{ portal_code: string; connected: number; demo: number; error: number; total: number }>(
      `select portal_code,
              count(*) filter (where connection_status in ('connected','pending_approval','demo_mode'))::int as connected,
              count(*) filter (where mode='demo')::int as demo,
              count(*) filter (where connection_status='error')::int as error,
              count(*)::int as total
       from portal_accounts
       group by portal_code
       order by portal_code`,
    ),
    sql<{
      account_id: string;
      slug: string;
      business_name: string | null;
      portals: number;
      publications: number;
      enquiries: number;
      failed: number;
    }>(
      `select a.id as account_id, a.slug, p.business_name,
              (select count(*)::int from portal_accounts pa where pa.account_id=a.id) as portals,
              (select count(*)::int from portal_listings pl where pl.account_id=a.id and pl.status <> 'draft') as publications,
              (select count(*)::int from leads l where l.account_id=a.id and l.source = any($1::text[])) as enquiries,
              (select count(*)::int from portal_publish_jobs j where j.account_id=a.id and j.status='failed') as failed
       from accounts a
       left join dealer_profiles p on p.account_id=a.id
       where exists (select 1 from portal_accounts pa where pa.account_id=a.id)
       order by enquiries desc, publications desc`,
      [[...PORTAL_CODES]],
    ),
    sql<{ portal_code: string; count: number }>(
      `select portal_code, count(*)::int as count
       from portal_sync_logs
       where status='failed'
       group by portal_code
       order by count desc`,
    ),
  ]);

  const t = totals[0];
  return {
    summary: {
      dealers_using_integrations: t?.dealers_with_integrations ?? 0,
      total_publications: t?.total_publications ?? 0,
      published_live: t?.published_live ?? 0,
      demo_simulated: t?.demo_simulated ?? 0,
      portal_enquiries: t?.portal_enquiries ?? 0,
      failed_integrations: t?.failed_jobs ?? 0,
    },
    connection_counts: connections,
    adoption_by_dealer: adoption,
    failures_by_portal: failed,
  };
}
