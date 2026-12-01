import Link from "next/link";
import { Button } from "@/components/ui/button";
import { listPortalCapabilityMatrices } from "@/lib/integrations/portals/capability-registry";
import { validatePortalEnvironment } from "@/lib/integrations/portals/env-validation";
import { listPortalIntegrations } from "@/lib/integrations/portals/service";
import { getDealerContext } from "@/lib/session";
import { canUseFeature } from "@/lib/billing/tenant-entitlements";
import { FeatureLocked } from "@/components/portal/feature-locked";
import { IntegrationsClient } from "./integrations-client";

export default async function PortalIntegrationsPage() {
  const { account } = await getDealerContext();
  const gate = await canUseFeature(account.id, "portal_integrations");
  if (!gate.allowed) {
    return (
      <FeatureLocked featureLabel="Portal integrations" featureKey="portal_integrations" />
    );
  }
  const portals = await listPortalIntegrations(account.id);
  const matrices = listPortalCapabilityMatrices();
  const env = validatePortalEnvironment();

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold leading-8 tracking-tight">Integrations</h1>
          <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
            Connect 99acres, Housing.com, Magicbricks, Justdial, and NoBroker. Demo Mode uses
            simulated adapters only — it never reports a real portal publication. No portal is
            production-ready until official API docs and live verification succeed.
          </p>
        </div>
        <Button asChild size="sm">
          <Link href="/portal/integrations/onboarding">Production onboarding</Link>
        </Button>
      </div>
      {env.blockers.length > 0 ? (
        <p className="rounded-md border border-border px-3 py-2 text-sm text-muted-foreground">
          Live claims blocked: {env.blockers.length} environment issue
          {env.blockers.length === 1 ? "" : "s"} (see onboarding wizard). Demo Mode still works.
        </p>
      ) : null}
      <p className="text-xs text-muted-foreground">
        Capability matrix:{" "}
        {matrices
          .map((m) => `${m.display_name} · placeholder`)
          .join(" · ")}
      </p>
      <IntegrationsClient portals={portals} />
    </div>
  );
}
