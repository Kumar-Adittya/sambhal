import { getDealerContext } from "@/lib/session";
import { canUseFeature } from "@/lib/billing/tenant-entitlements";
import { AgentQueueWorkspace } from "@/components/voice/agent-queue-workspace";

export default async function CallQueuePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const campaignId = typeof sp.campaign_id === "string" ? sp.campaign_id : undefined;
  const { account } = await getDealerContext();
  const gate = await canUseFeature(account.id, "agent_calling");
  if (!gate.allowed) {
    return (
      <div className="space-y-4">
        <h1 className="font-display text-3xl">Agent calling queue</h1>
        <p className="text-[var(--muted-foreground)]">agent_calling entitlement required.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4 animate-rise">
      <div>
        <h1 className="font-display text-3xl">Agent calling queue</h1>
        <p className="text-[var(--muted-foreground)]">
          Claim leads exclusively, place provider-mediated click-to-call, and sync dispositions to
          CRM.
        </p>
      </div>
      <AgentQueueWorkspace campaignId={campaignId} />
    </div>
  );
}
