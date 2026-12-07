import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { getDealerContext } from "@/lib/session";
import { canUseFeature } from "@/lib/billing/tenant-entitlements";
import { FeatureLocked } from "@/components/portal/feature-locked";
import { getWaCredentialPublicStatus } from "@/lib/whatsapp/cloud-api";
import { getWhatsAppAnalytics } from "@/lib/whatsapp/analytics";
import { getTemplatesSyncedAt } from "@/lib/whatsapp/templates";
import { resolveTenantWaOnboardingState } from "@/lib/whatsapp/onboarding-state";
import { sqlOne } from "@/lib/db";
import { formatDateTime } from "@/lib/utils";
import { WhatsAppOnboardingForm } from "./wa-onboarding-form";
import { WaConnectionsPanel } from "./connections-panel";
import Link from "next/link";
import { SettingsShortcut } from "@/components/settings/settings-shortcut";

export default async function WhatsAppSetupPage() {
  const { account } = await getDealerContext();
  const gate = await canUseFeature(account.id, "whatsapp_inbox");
  if (!gate.allowed) {
    return <FeatureLocked featureLabel="WhatsApp setup" featureKey="whatsapp_inbox" />;
  }
  const [status, analytics, templatesSyncedAt, errRow] = await Promise.all([
    getWaCredentialPublicStatus(account.id),
    getWhatsAppAnalytics(account.id),
    getTemplatesSyncedAt(account.id),
    sqlOne<{ last_wa_error: string | null }>(
      `select last_wa_error from account_wa where account_id=$1`,
      [account.id],
    ),
  ]);
  const { embeddedSignupConfigured } = await import("@/lib/whatsapp/embedded-signup");
  const { getPlatformMetaRuntimeConfig } = await import("@/lib/whatsapp/platform-meta");
  const [embeddedSignupAvailable, platformMeta] = await Promise.all([
    embeddedSignupConfigured(),
    getPlatformMetaRuntimeConfig(),
  ]);
  const origin = (
    process.env.APP_ORIGIN?.trim() ||
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    ""
  ).replace(/\/$/, "");
  const webhookUrl = origin
    ? `${origin}${platformMeta.webhook_callback_path || "/api/webhooks/whatsapp"}`
    : platformMeta.webhook_callback_path || "/api/webhooks/whatsapp";

  const lifecycle = resolveTenantWaOnboardingState({
    suspended_by_admin: status.suspended_by_admin,
    reauth_required: status.reauth_required,
    connection_status: status.connection_status,
    raw_connection_status: status.raw_connection_status,
    mode: status.mode,
    configured: status.configured,
    phone_number_id: status.phone_number_id,
    waba_id: status.waba_id,
    webhook_verify_token_configured: status.webhook_verify_token_configured,
    app_secret_configured: status.app_secret_configured,
    last_connection_test_ok: status.last_connection_test_ok,
    last_wa_error: errRow?.last_wa_error ?? status.last_wa_error,
  });

  return (
    <div className="space-y-6 animate-rise">
      <div className="flex flex-wrap items-start justify-between gap-4">
      <div>
        <p className="text-xs font-medium uppercase tracking-wide text-[var(--muted-foreground)]">
          <Link href="/portal/settings?section=whatsapp" className="hover:text-foreground hover:underline">
            Settings
          </Link>{" "}
          · Integrations · WhatsApp
        </p>
        <h1 className="font-display text-3xl text-[var(--foreground)]">WhatsApp Business</h1>
        <p className="text-[var(--muted-foreground)]">
          Connect with Meta for self-service setup. Manual Cloud API credentials stay under Advanced
          / Support for existing dealers.
        </p>
      </div>
      <SettingsShortcut section="whatsapp" label="All WhatsApp settings" />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Connection</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <p>
              Status:{" "}
              <Badge tone={lifecycle.tone}>{lifecycle.label}</Badge>
            </p>
            <p className="text-xs text-[var(--muted-foreground)]">{lifecycle.message}</p>
            {status.status_message ? (
              <p className="text-xs text-[var(--destructive)]">{status.status_message}</p>
            ) : null}
            <p>Mode: {status.mode}</p>
            <p>Phone number ID: {status.phone_number_id || "—"}</p>
            <p>WABA ID: {status.waba_id || "—"}</p>
            <p>Display: {status.display_number || "—"}</p>
            <p>Token hint: {status.token_hint || "not set"}</p>
            <p>
              Token expiry: {formatDateTime(status.token_expires_at)}
              {status.token_expiring_soon ? " (expiring soon)" : ""}
            </p>
            <p>
              Last test:{" "}
              {status.last_connection_test_at
                ? `${status.last_connection_test_ok ? "OK" : "Failed"} · ${formatDateTime(status.last_connection_test_at)}`
                : "—"}
            </p>
            <p>
              Webhook verify token:{" "}
              {status.webhook_verify_token_configured ? "configured" : "missing"}
            </p>
            <p>
              App secret:{" "}
              {status.app_secret_configured ? "configured" : "missing"}
            </p>
            <p className="pt-1 text-xs text-[var(--muted-foreground)]">
              Inbox:{" "}
              <Link href="/portal/inbox" className="text-[var(--primary)] underline">
                open conversations
              </Link>
              {" · "}
              <Link href="/portal/whatsapp/bot" className="text-[var(--primary)] underline">
                Bot Builder
              </Link>
              {" · "}
              <Link href="/portal/settings" className="text-[var(--primary)] underline">
                settings
              </Link>
            </p>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Connect WhatsApp</CardTitle>
          </CardHeader>
          <CardContent>
            <WhatsAppOnboardingForm
              initial={{
                phone_number_id: status.phone_number_id || "",
                waba_id: status.waba_id || "",
                display_number: status.display_number || "",
                mode: (status.mode as "demo" | "live") || "demo",
                token_expires_at: status.token_expires_at || "",
                templates_synced_at: templatesSyncedAt,
                last_wa_error: errRow?.last_wa_error ?? null,
              }}
              webhookUrl={webhookUrl}
              statusHints={{
                token_hint: status.token_hint,
                webhook_verify_token_configured: status.webhook_verify_token_configured,
                app_secret_configured: status.app_secret_configured,
                token_expiring_soon: status.token_expiring_soon,
              }}
              embeddedSignupAvailable={embeddedSignupAvailable}
              metaAppId={platformMeta.meta_app_id || ""}
              embeddedConfigId={platformMeta.embedded_signup_config_id || ""}
              lifecycleLabel={lifecycle.label}
              lifecycleMessage={lifecycle.message}
            />
          </CardContent>
        </Card>
      </div>

      <WaConnectionsPanel accountId={account.id} />

      <Card>
        <CardHeader>
          <CardTitle>WhatsApp analytics ({analytics.mode})</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="mb-4 text-sm text-[var(--muted-foreground)]">{analytics.metrics_note}</p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 text-sm">
            <div>
              <p className="text-[var(--muted-foreground)]">Conversations</p>
              <p className="text-2xl font-semibold">{analytics.conversations.total}</p>
            </div>
            <div>
              <p className="text-[var(--muted-foreground)]">Messages sent (live)</p>
              <p className="text-2xl font-semibold">{analytics.messages.sent}</p>
            </div>
            <div>
              <p className="text-[var(--muted-foreground)]">Delivered</p>
              <p className="text-2xl font-semibold">{analytics.messages.delivered_live_only}</p>
            </div>
            <div>
              <p className="text-[var(--muted-foreground)]">Demo simulated (not delivered)</p>
              <p className="text-2xl font-semibold">{analytics.messages.demo_not_delivered}</p>
            </div>
            <div>
              <p className="text-[var(--muted-foreground)]">Read</p>
              <p className="text-2xl font-semibold">{analytics.messages.read}</p>
            </div>
            <div>
              <p className="text-[var(--muted-foreground)]">Failed</p>
              <p className="text-2xl font-semibold">{analytics.messages.failed}</p>
            </div>
            <div>
              <p className="text-[var(--muted-foreground)]">Lead response (h)</p>
              <p className="text-2xl font-semibold">
                {analytics.lead_response_time_hours ?? "—"}
              </p>
            </div>
            <div>
              <p className="text-[var(--muted-foreground)]">Follow-up completion</p>
              <p className="text-2xl font-semibold">
                {analytics.follow_up_completion_rate_pct != null
                  ? `${analytics.follow_up_completion_rate_pct}%`
                  : "—"}
              </p>
            </div>
            <div>
              <p className="text-[var(--muted-foreground)]">Visit conversion</p>
              <p className="text-2xl font-semibold">
                {analytics.site_visit_conversion_pct != null
                  ? `${analytics.site_visit_conversion_pct}%`
                  : "—"}
              </p>
            </div>
            <div>
              <p className="text-[var(--muted-foreground)]">WA campaigns</p>
              <p className="text-2xl font-semibold">{analytics.campaigns.whatsapp_campaigns}</p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
