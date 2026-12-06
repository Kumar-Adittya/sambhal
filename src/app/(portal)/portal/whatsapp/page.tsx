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
  const embeddedSignupAvailable = Boolean(
    process.env.META_APP_ID?.trim() &&
      process.env.META_APP_SECRET?.trim() &&
      process.env.WHATSAPP_EMBEDDED_SIGNUP_CONFIG_ID?.trim(),
  );

  return (
    <div className="space-y-6 animate-rise">
      <div>
        <h1 className="font-display text-3xl text-[var(--foreground)]">WhatsApp Business</h1>
        <p className="text-[var(--muted-foreground)]">
          Meta Cloud API onboarding. Credentials stay encrypted server-side. Connected only after a
          successful Graph API test.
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
              <Badge tone={status.connection_status === "connected" ? "success" : "warning"}>
                {status.connection_status}
              </Badge>
            </p>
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
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Secure onboarding</CardTitle>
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
              embeddedSignupAvailable={embeddedSignupAvailable}
              metaAppId={process.env.META_APP_ID?.trim() || ""}
              embeddedConfigId={process.env.WHATSAPP_EMBEDDED_SIGNUP_CONFIG_ID?.trim() || ""}
            />
            <p className="mt-4 text-xs text-[var(--muted-foreground)]">
              Webhook URL: <code>/api/webhooks/whatsapp</code> · Use platform{" "}
              <code>WHATSAPP_WEBHOOK_VERIFY_TOKEN</code> in Meta Developer Console. Subscribe to
              messages and message status. See{" "}
              <Link href="/portal/inbox" className="text-[var(--primary)] underline">
                inbox
              </Link>
              .
            </p>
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
