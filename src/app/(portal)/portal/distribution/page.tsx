import {
  listPortalIntegrations,
  listPortalListings,
  listPortalSyncLogs,
} from "@/lib/integrations/portals/service";
import { listPublishJobs } from "@/lib/integrations/portals/jobs";
import { isPortalCode } from "@/lib/integrations/portals/types";
import { getListings } from "@/lib/queries";
import { getDealerContext } from "@/lib/session";
import { DistributionClient } from "./distribution-client";

export default async function PortalDistributionPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q : "";
  const status = typeof sp.status === "string" ? sp.status : "all";
  const portal = typeof sp.portal === "string" ? sp.portal : "all";
  const page = Math.max(1, Number(typeof sp.page === "string" ? sp.page : 1) || 1);
  const { account } = await getDealerContext();

  const portalCode = isPortalCode(portal) ? portal : "all";

  const [listings, portals, history, syncLogs, jobs] = await Promise.all([
    getListings(account.id),
    listPortalIntegrations(account.id),
    listPortalListings(account.id, {
      q,
      status,
      portalCode,
      page,
      pageSize: 10,
    }),
    listPortalSyncLogs(account.id, 40),
    listPublishJobs(account.id, { limit: 40 }),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold leading-8 tracking-tight">Distribution</h1>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
          Select inventory, validate portal-specific fields, queue publish jobs, and track
          publication history. Demo responses are labeled DEMO and never count as live Published.
        </p>
      </div>
      <DistributionClient
        listings={listings.map((l) => ({
          id: l.id,
          title: l.title,
          property_code: l.property_code,
          city: l.city,
          locality: l.locality,
          price: Number(l.price),
          active: l.active,
        }))}
        portals={portals.map((p) => ({
          code: p.code,
          name: p.name,
          strategy: p.strategy,
          account: {
            status_label: p.account.status_label,
            mode: p.account.mode,
            can_publish: p.account.can_publish,
            connection_status: p.account.connection_status,
          },
        }))}
        portalListings={history.rows}
        historyMeta={{
          page: history.page,
          pageSize: history.pageSize,
          total: history.total,
          totalPages: history.totalPages,
          q,
          status,
          portal,
        }}
        syncLogs={syncLogs}
        jobs={jobs.map((j) => ({
          id: j.id,
          portal_code: j.portal_code,
          listing_id: j.listing_id,
          action: j.action,
          status: j.status,
          demo: j.demo,
          attempts: j.attempts,
          last_error: j.last_error,
          created_at: j.created_at,
        }))}
      />
    </div>
  );
}
