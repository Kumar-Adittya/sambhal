import Link from "next/link";
import { Button } from "@/components/ui/button";
import { listPortalCapabilityMatrices } from "@/lib/integrations/portals/capability-registry";
import { validatePortalEnvironment } from "@/lib/integrations/portals/env-validation";
import { getDealerContext } from "@/lib/session";
import { PortalOnboardingWizard } from "./onboarding-wizard";

export default async function PortalOnboardingPage() {
  await getDealerContext();
  const matrices = listPortalCapabilityMatrices();
  const env = validatePortalEnvironment();

  return (
    <div className="space-y-6 animate-rise">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold leading-8 tracking-tight">
            Portal integration onboarding
          </h1>
          <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
            Configure authorized credentials, review capability status, verify connection, and
            activate feeds or webhooks. Demo Mode remains available. No portal is marked Connected
            without verified partner API testing.
          </p>
        </div>
        <div className="flex gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href="/portal/integrations">Integrations</Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href="/portal/sync-monitor">Sync monitor</Link>
          </Button>
        </div>
      </div>

      <PortalOnboardingWizard matrices={matrices} envBlockers={env.blockers} />
    </div>
  );
}
