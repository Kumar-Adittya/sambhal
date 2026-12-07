import { Suspense } from "react";
import { getDealerContext } from "@/lib/session";
import { canUseFeature } from "@/lib/billing/tenant-entitlements";
import {
  CommunicationsSectionPicker,
  CommunicationsSideNav,
} from "@/components/campaigns/communications-nav";

/**
 * Communications layout: page content in the centre, module navigation on the right.
 * The right panel is flush with the portal header and viewport edge on `xl+` (1280px);
 * below `xl` (tablet and mobile) it becomes a section selector that opens a drawer.
 */
export default async function CommunicationsLayout({ children }: { children: React.ReactNode }) {
  const { account } = await getDealerContext();
  const waTemplates = await canUseFeature(account.id, "whatsapp_inbox");
  const features = { whatsapp_inbox: waTemplates.allowed };

  return (
    <div className="xl:-my-6 xl:-mr-6 xl:flex xl:min-h-[calc(100dvh-3.5rem)]">
      <div className="min-w-0 flex-1 xl:py-6 xl:pr-6">
        <div className="mb-5 xl:hidden">
          <Suspense fallback={<div className="h-10" />}>
            <CommunicationsSectionPicker features={features} />
          </Suspense>
        </div>
        {children}
      </div>
      <aside className="hidden w-[232px] shrink-0 border-l border-sidebar-border bg-sidebar xl:block 2xl:w-[248px]">
        <div className="sticky top-14 max-h-[calc(100dvh-3.5rem)] overflow-y-auto">
          <Suspense fallback={null}>
            <CommunicationsSideNav features={features} />
          </Suspense>
        </div>
      </aside>
    </div>
  );
}
