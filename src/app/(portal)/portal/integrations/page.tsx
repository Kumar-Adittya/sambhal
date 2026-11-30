import { listPortalIntegrations } from "@/lib/integrations/portals/service";
import { getDealerContext } from "@/lib/session";
import { IntegrationsClient } from "./integrations-client";

export default async function PortalIntegrationsPage() {
  const { account } = await getDealerContext();
  const portals = await listPortalIntegrations(account.id);

  return (
    <div className="space-y-5 animate-rise">
      <div>
        <h1 className="font-display text-3xl text-[var(--brand)]">Portal integrations</h1>
        <p className="mt-1 max-w-3xl text-sm text-[var(--muted)]">
          Connect 99acres, Housing.com, Magicbricks, Justdial, and NoBroker. Demo Mode uses
          simulated adapters only — it never reports a real portal publication.
        </p>
      </div>
      <IntegrationsClient portals={portals} />
    </div>
  );
}
