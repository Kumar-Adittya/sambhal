import Link from "next/link";
import { getDealerContext } from "@/lib/session";
import { canUseFeature } from "@/lib/billing/tenant-entitlements";
import { CallCampaignWizard } from "@/components/voice/call-campaign-wizard";

export default async function NewCallCampaignPage() {
  const { account } = await getDealerContext();
  const gate = await canUseFeature(account.id, "call_campaigns");
  if (!gate.allowed) {
    return (
      <div className="space-y-4">
        <h1 className="font-display text-3xl">Create call campaign</h1>
        <p className="text-[var(--muted-foreground)]">call_campaigns entitlement required.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4 animate-rise">
      <div>
        <Link
          href="/portal/communication/call-campaigns"
          className="text-sm text-[var(--muted-foreground)] hover:underline"
        >
          ← Call Campaigns
        </Link>
        <h1 className="font-display text-3xl">New call campaign</h1>
      </div>
      <CallCampaignWizard />
    </div>
  );
}
