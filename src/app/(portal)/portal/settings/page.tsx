import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { getDealerContext } from "@/lib/session";
import { ensureSeeded, sqlOne } from "@/lib/db";
import { getWaCredentialPublicStatus } from "@/lib/whatsapp/cloud-api";
import { resolveTenantWaOnboardingState } from "@/lib/whatsapp/onboarding-state";
import { SettingsProfileForm } from "./settings-form";

export default async function SettingsPage() {
  await ensureSeeded();
  const { account, profile } = await getDealerContext();
  const [waStatus, config, waPrefs] = await Promise.all([
    getWaCredentialPublicStatus(account.id),
    sqlOne<Record<string, unknown>>(`select * from account_config where account_id=$1`, [
      account.id,
    ]),
    sqlOne<{ human_handover_pause_minutes: number | null }>(
      `select human_handover_pause_minutes from account_wa where account_id=$1`,
      [account.id],
    ),
  ]);
  const waLifecycle = resolveTenantWaOnboardingState({
    suspended_by_admin: waStatus.suspended_by_admin,
    reauth_required: waStatus.reauth_required,
    connection_status: waStatus.connection_status,
    raw_connection_status: waStatus.raw_connection_status,
    mode: waStatus.mode,
    configured: waStatus.configured,
    phone_number_id: waStatus.phone_number_id,
    waba_id: waStatus.waba_id,
    webhook_verify_token_configured: waStatus.webhook_verify_token_configured,
    app_secret_configured: waStatus.app_secret_configured,
    last_connection_test_ok: waStatus.last_connection_test_ok,
    last_wa_error: waStatus.last_wa_error,
  });

  return (
    <div className="space-y-6 animate-rise">
      <div>
        <h1 className="font-display text-3xl text-[var(--foreground)]">Settings</h1>
        <p className="text-[var(--muted-foreground)]">Account, WhatsApp, and workspace preferences.</p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>Account</CardTitle>
            <Badge tone={account.status === "active" ? "success" : "warning"}>
              {account.status}
            </Badge>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <p>
              <span className="text-[var(--muted-foreground)]">Slug:</span> {account.slug}
            </p>
            <p>
              <span className="text-[var(--muted-foreground)]">Product:</span> {account.product_name}
            </p>
            <p>
              <span className="text-[var(--muted-foreground)]">Demo:</span> {account.is_demo ? "yes" : "no"}
            </p>
            <p>
              <span className="text-[var(--muted-foreground)]">Owner email:</span>{" "}
              {account.owner_email || "—"}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Integrations · WhatsApp</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <p>
              Status:{" "}
              <Badge tone={waLifecycle.tone}>{waLifecycle.label}</Badge>
            </p>
            <p>Display number: {waStatus.display_number || "—"}</p>
            <p className="text-xs text-[var(--muted-foreground)]">{waLifecycle.message}</p>
            <p className="text-[var(--muted-foreground)]">
              Tokens are stored encrypted server-side and never returned to the browser.
            </p>
            <Link
              href="/portal/settings/integrations/whatsapp"
              className="text-[var(--primary)] underline"
            >
              Open WhatsApp integration
            </Link>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Business profile</CardTitle>
        </CardHeader>
        <CardContent>
          <SettingsProfileForm
            profile={{
              business_name: profile?.business_name || "",
              owner_name: profile?.owner_name || "",
              mobile: profile?.mobile || "",
              whatsapp_number: profile?.whatsapp_number || "",
              email: profile?.email || "",
              city: profile?.city || "",
              business_address: profile?.business_address || "",
              description: profile?.description || "",
              maps_url: profile?.maps_url || "",
              onboarding_step: profile?.onboarding_step || 6,
              onboarding_completed: profile?.onboarding_completed || false,
            }}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Config snapshot</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-[var(--muted-foreground)]">
          <pre className="overflow-x-auto rounded-lg bg-[var(--muted)] p-3 text-xs">
            {JSON.stringify(
              {
                business_type: config?.business_type,
                cities_served: config?.cities_served,
                localities_served: config?.localities_served,
                languages: config?.languages,
                handover_minutes: waPrefs?.human_handover_pause_minutes,
              },
              null,
              2,
            )}
          </pre>
        </CardContent>
      </Card>
    </div>
  );
}
