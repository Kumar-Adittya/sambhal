import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { getDealerContext } from "@/lib/session";
import { canUseFeature } from "@/lib/billing/tenant-entitlements";
import { FeatureLocked } from "@/components/portal/feature-locked";
import { getWaCredentialPublicStatus } from "@/lib/whatsapp/cloud-api";
import { getWhatsAppAnalytics } from "@/lib/whatsapp/analytics";
import { getTemplatesSyncedAt } from "@/lib/whatsapp/templates";
import { sqlOne } from "@/lib/db";
import { WhatsAppOnboardingForm } from "./wa-onboarding-form";
import Link from "next/link";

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

  return (
    <div className="space-y-6 animate-rise">
      <div>
        <h1 className="font-display text-3xl text-[var(--foreground)]">WhatsApp Business</h1>
        <p className="text-[var(--muted-foreground)]">
          Configure this dealer&apos;s Meta Cloud API credentials in the UI. Values are encrypted per
          tenant — rotating an access token does not require a redeploy.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Connection</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <p>
              Status:{" "}
              <Badge
                tone={
                  status.suspended_by_admin || status.reauth_required
                    ? "danger"
                    : status.connection_status === "connected"
                      ? "success"
                      : "warning"
                }
              >
                {status.connection_status}
              </Badge>
            </p>
            {status.status_message ? (
              <p className="text-xs text-[var(--destructive)]">{status.status_message}</p>
            ) : null}
            <p>Mode: {status.mode}</p>
            <p>Phone number ID: {status.phone_number_id || "—"}</p>
            <p>WABA ID: {status.waba_id || "—"}</p>
            <p>Display: {status.display_number || "—"}</p>
            <p>Token hint: {status.token_hint || "not set"}</p>
            <p>
              Token expiry: {status.token_expires_at || "—"}
              {status.token_expiring_soon ? " (expiring soon)" : ""}
            </p>
            <p>
              Last test:{" "}
              {status.last_connection_test_at
                ? `${status.last_connection_test_ok ? "OK" : "Failed"} · ${status.last_connection_test_at}`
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
            </p>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Dealer credentials</CardTitle>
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
            />
          </CardContent>
        </Card>
      </div>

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
