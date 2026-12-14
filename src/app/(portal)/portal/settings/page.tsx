import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { getDealerContext } from "@/lib/session";
import { ensureSeeded, sqlOne } from "@/lib/db";
import { getWaCredentialPublicStatus } from "@/lib/whatsapp/cloud-api";
import { resolveTenantWaOnboardingState } from "@/lib/whatsapp/onboarding-state";
import { getTenantEntitlements } from "@/lib/billing/tenant-entitlements";
import { SettingsCenter, UnsavedChangesGuard } from "@/components/settings/settings-center";
import { isSettingsSection } from "@/components/settings/settings-catalog";
import { SettingsProfileForm } from "./settings-form";
import { ChangePasswordForm } from "./change-password-form";

/**
 * Settings Center. Same data reads as before; the page now groups every existing setting by
 * feature and links to the page that owns it. `?section=` selects the category.
 */
export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await ensureSeeded();
  const { account, profile, user } = await getDealerContext();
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

  const role = user.role;
  const entitlements = await getTenantEntitlements(account.id);
  const features: Record<string, boolean | number> = {};
  for (const [k, v] of Object.entries(entitlements.features || {})) {
    features[k] = v as boolean | number;
  }
  const sp = await searchParams;
  const rawSection = Array.isArray(sp.section) ? sp.section[0] : sp.section;
  const section = isSettingsSection(rawSection) ? rawSection : "workspace";

  return (
    <div className="animate-rise">
      <SettingsCenter
        section={section}
        role={role}
        features={features}
        statuses={{
          "wa-connection": { label: waLifecycle.label, tone: waLifecycle.tone },
          account: {
            label: account.status,
            tone: account.status === "active" ? "success" : "warning",
          },
        }}
        inline={{
          account: (
            <Card>
              <CardHeader className="flex-row items-center justify-between">
                <CardTitle>Account details</CardTitle>
                <Badge tone={account.status === "active" ? "success" : "warning"}>
                  {account.status}
                </Badge>
              </CardHeader>
              <CardContent>
                <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
                  <div>
                    <dt className="text-muted-foreground">Slug</dt>
                    <dd className="font-medium">{account.slug}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Product</dt>
                    <dd className="font-medium">{account.product_name}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Demo workspace</dt>
                    <dd className="font-medium">{account.is_demo ? "Yes" : "No"}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Owner email</dt>
                    <dd className="font-medium">{account.owner_email || "—"}</dd>
                  </div>
                </dl>
                <details className="mt-4 text-sm">
                  <summary className="cursor-pointer text-muted-foreground hover:text-foreground">
                    Configuration snapshot
                  </summary>
                  <pre className="mt-2 overflow-x-auto rounded-md bg-muted p-3 text-xs text-muted-foreground">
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
                </details>
              </CardContent>
            </Card>
          ),
          "business-profile": (
            <Card>
              <CardHeader>
                <CardTitle>Business profile</CardTitle>
                <p className="text-sm text-muted-foreground">
                  Shown on your microsite and used in messages to buyers.
                </p>
              </CardHeader>
              <CardContent>
                <UnsavedChangesGuard>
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
                </UnsavedChangesGuard>
              </CardContent>
            </Card>
          ),
          password: (
            <Card>
              <CardHeader>
                <CardTitle>Password</CardTitle>
                <p className="text-sm text-muted-foreground">
                  Change your sign-in password. Use this after logging in with a temporary password.
                </p>
              </CardHeader>
              <CardContent>
                <ChangePasswordForm />
              </CardContent>
            </Card>
          ),
        }}
      />
    </div>
  );
}
