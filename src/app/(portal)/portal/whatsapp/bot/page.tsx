import Link from "next/link";
import { getDealerContext } from "@/lib/session";
import { canUseFeature } from "@/lib/billing/tenant-entitlements";
import { FeatureLocked } from "@/components/portal/feature-locked";
import { getBotConfig } from "@/lib/whatsapp/bot";
import { ensureRoutingConfig, listEligibleAgents } from "@/lib/whatsapp/agent-routing";
import { WaBotSettingsForm } from "./bot-settings-form";

/**
 * Phase 8 — Bot Builder settings surface.
 * Reuses existing /api/whatsapp/bot and bot engine; does not duplicate runtime logic.
 */
export default async function WhatsAppBotPage() {
  const { account, user } = await getDealerContext();
  if (user.role === "agent") {
    const { redirect } = await import("next/navigation");
    redirect("/portal/inbox");
  }
  const gate = await canUseFeature(account.id, "whatsapp_bot");
  if (!gate.allowed) {
    return <FeatureLocked featureLabel="WhatsApp Bot" featureKey="whatsapp_bot" />;
  }

  const [config, routing, agents] = await Promise.all([
    getBotConfig(account.id),
    ensureRoutingConfig(account.id),
    listEligibleAgents(account.id),
  ]);

  return (
    <div className="space-y-6 animate-rise">
      <div>
        <p className="text-xs font-medium uppercase tracking-wide text-[var(--muted-foreground)]">
          WhatsApp · Bot Builder
        </p>
        <h1 className="font-display text-3xl text-[var(--foreground)]">Bot & routing</h1>
        <p className="text-[var(--muted-foreground)]">
          Configure auto-replies and agent handover. Outbound bot messages use the multi-connection
          gateway for the inbound line.
        </p>
        <p className="mt-2 text-sm">
          <Link href="/portal/whatsapp" className="text-[var(--primary)] underline">
            ← WhatsApp connection
          </Link>
          {" · "}
          <Link href="/portal/inbox" className="text-[var(--primary)] underline">
            Inbox
          </Link>
        </p>
      </div>

      <WaBotSettingsForm
        initialConfig={
          config
            ? {
                enabled: Boolean(config.enabled),
                preferred_language: config.preferred_language || "en",
                tone: config.tone || "friendly",
                instruction_prompt: config.instruction_prompt || "",
                business_introduction: config.business_introduction || "",
                escalation_rules: config.escalation_rules || "",
              }
            : null
        }
        initialRouting={{
          strategy: routing?.strategy || "round_robin",
          fallback_message: routing?.fallback_message || "",
          notify_admin_on_queue: Boolean(routing?.notify_admin_on_queue),
          timezone: routing?.timezone || "Asia/Kolkata",
          working_hours_enabled: Boolean(routing?.working_hours_enabled),
          working_hours: {
            start: routing?.working_hours?.start || "09:00",
            end: routing?.working_hours?.end || "19:00",
            days: routing?.working_hours?.days?.length
              ? routing.working_hours.days
              : [1, 2, 3, 4, 5, 6],
          },
          outside_hours_message:
            routing?.outside_hours_message ||
            "Thanks for messaging us. Our team is currently offline. We will reply during working hours.",
        }}
        agents={agents.map((a) => ({
          id: a.id,
          name: a.name,
          availability: a.agent_availability,
          active_count: a.active_count,
        }))}
      />
    </div>
  );
}
