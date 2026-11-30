import { listPortalIntegrations, listPortalListings } from "@/lib/integrations/portals/service";
import { getListings } from "@/lib/queries";
import { getDealerContext } from "@/lib/session";
import { DistributionClient } from "./distribution-client";

export default async function PortalDistributionPage() {
  const { account } = await getDealerContext();
  const [listings, portals, portalListings] = await Promise.all([
    getListings(account.id),
    listPortalIntegrations(account.id),
    listPortalListings(account.id),
  ]);

  return (
    <div className="space-y-5 animate-rise">
      <div>
        <h1 className="font-display text-3xl text-[var(--brand)]">Property distribution</h1>
        <p className="mt-1 max-w-3xl text-sm text-[var(--muted)]">
          Select a property, choose connected portals, validate portal-specific fields, then submit
          publish / update / delist requests. Tenant isolation is enforced by account session.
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
          account: {
            status_label: p.account.status_label,
            mode: p.account.mode,
            can_publish: p.account.can_publish,
          },
        }))}
        portalListings={portalListings}
      />
    </div>
  );
}
