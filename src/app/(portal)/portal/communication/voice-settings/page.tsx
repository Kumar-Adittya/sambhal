import { getDealerContext } from "@/lib/session";
import { canUseFeature } from "@/lib/billing/tenant-entitlements";
import { VoiceSettingsPanel } from "@/components/voice/voice-settings-panel";

export default async function VoiceSettingsPage() {
  const { account } = await getDealerContext();
  const gate = await canUseFeature(account.id, "call_campaigns");
  if (!gate.allowed) {
    return (
      <div className="space-y-4">
        <h1 className="font-display text-3xl">Voice Settings</h1>
        <p className="text-[var(--muted-foreground)]">call_campaigns entitlement required.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4 animate-rise">
      <div>
        <h1 className="font-display text-3xl">Voice Settings</h1>
        <p className="text-[var(--muted-foreground)]">
          Provider configuration, IVR flows, and runtime mode. Secrets stay server-side.
        </p>
      </div>
      <VoiceSettingsPanel />
    </div>
  );
}
