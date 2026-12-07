import { Suspense } from "react";
import { SettingsShortcut } from "@/components/settings/settings-shortcut";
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
          <div className="flex items-center gap-2">
            <div className="min-w-0 flex-1">
              <Suspense fallback={<div className="h-10" />}>
                <CommunicationsSectionPicker features={features} />
              </Suspense>
            </div>
            <SettingsShortcut section="campaigns" label="Settings" className="h-10" />
          </div>
        </div>
        {children}
      </div>
      <aside className="hidden w-[232px] shrink-0 border-l border-sidebar-border bg-sidebar xl:block 2xl:w-[248px]">
        <div className="sticky top-14 max-h-[calc(100dvh-3.5rem)] overflow-y-auto">
          <Suspense fallback={null}>
            <CommunicationsSideNav features={features} />
          </Suspense>
          <div className="border-t border-sidebar-border px-3 py-4">
            <SettingsShortcut section="campaigns" label="Campaign settings" className="w-full" />
          </div>
        </div>
      </aside>
    </div>
  );
}
