import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { getDealerContext } from "@/lib/session";
import { ensureSeeded, sqlOne } from "@/lib/db";
import { OnboardingWizard } from "./wizard";

const STEPS = [
  "Business profile",
  "Service areas",
  "WhatsApp setup",
  "First listing",
  "Microsite",
  "Go live",
];

export default async function OnboardingPage() {
  await ensureSeeded();
  const { account, profile } = await getDealerContext();
  const [config, wa, microsite, listingCount] = await Promise.all([
    sqlOne<Record<string, unknown>>(`select * from account_config where account_id=$1`, [
      account.id,
    ]),
    sqlOne<{
      connection_status: string;
      display_number: string | null;
      welcome_message: string | null;
      auto_replies: boolean;
      lead_qualification: boolean;
      appointment_booking: boolean;
      callback_management: boolean;
      quotation_automation: boolean;
    }>(
      `select connection_status, display_number, welcome_message, auto_replies,
              lead_qualification, appointment_booking, callback_management,
              quotation_automation from account_wa where account_id=$1`,
      [account.id],
    ),
    sqlOne<{
      template_id: string;
      hero_title: string | null;
      hero_subtitle: string | null;
      about_text: string | null;
      primary_color: string | null;
      published: boolean;
    }>(`select * from microsite_settings where account_id=$1`, [account.id]),
    sqlOne<{ c: number }>(`select count(*)::int as c from listings where account_id=$1`, [
      account.id,
    ]),
  ]);

  const step = profile?.onboarding_step ?? 1;
  const completed = profile?.onboarding_completed ?? false;

  return (
    <div className="space-y-6 animate-rise">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl text-[var(--foreground)]">Onboarding</h1>
          <p className="text-[var(--muted-foreground)]">
            {completed
              ? "Setup complete — you can still update any step."
              : `Step ${step} of ${STEPS.length} · resume anytime`}
          </p>
        </div>
        <Badge tone={completed ? "success" : "warning"}>
          {completed ? "Completed" : "In progress"}
        </Badge>
      </div>

      <div className="flex flex-wrap gap-2">
        {STEPS.map((label, i) => {
          const n = i + 1;
          const done = completed || n < step;
          const current = !completed && n === step;
          return (
            <div
              key={label}
              className={`rounded-lg border px-3 py-2 text-sm ${
                current
                  ? "border-[var(--primary)] bg-[var(--brand-soft)] text-[var(--primary)]"
                  : done
                    ? "border-[var(--border)] bg-white text-[var(--foreground)]"
                    : "border-[var(--border)] text-[var(--muted-foreground)]"
              }`}
            >
              <span className="font-medium">{n}.</span> {label}
            </div>
          );
        })}
      </div>

      <OnboardingWizard
        step={step}
        completed={completed}
        profile={{
          business_name: profile?.business_name || "",
          owner_name: profile?.owner_name || "",
          mobile: profile?.mobile || "",
          whatsapp_number: profile?.whatsapp_number || "",
          email: profile?.email || "",
          business_address: profile?.business_address || "",
          city: profile?.city || "",
          description: profile?.description || "",
          maps_url: profile?.maps_url || "",
        }}
        config={{
          business_type: String(config?.business_type || "dealer"),
          cities_served: Array.isArray(config?.cities_served)
            ? (config?.cities_served as string[]).join(", ")
            : "",
          localities_served: Array.isArray(config?.localities_served)
            ? (config?.localities_served as string[]).join(", ")
            : "",
          property_segments: Array.isArray(config?.property_segments)
            ? (config?.property_segments as string[]).join(", ")
            : "",
          languages: Array.isArray(config?.languages)
            ? (config?.languages as string[]).join(", ")
            : "",
        }}
        wa={{
          display_number: wa?.display_number || "",
          welcome_message: wa?.welcome_message || "",
          connection_status: wa?.connection_status || "disconnected",
          auto_replies: wa?.auto_replies ?? true,
          lead_qualification: wa?.lead_qualification ?? true,
          appointment_booking: wa?.appointment_booking ?? true,
          callback_management: wa?.callback_management ?? true,
          quotation_automation: wa?.quotation_automation ?? true,
        }}
        microsite={{
          template_id: microsite?.template_id || "professional",
          hero_title: microsite?.hero_title || "",
          hero_subtitle: microsite?.hero_subtitle || "",
          about_text: microsite?.about_text || "",
          primary_color: microsite?.primary_color || "#0F3D2E",
          published: microsite?.published ?? false,
        }}
        listingCount={listingCount?.c ?? 0}
        slug={account.slug}
      />

      <Card>
        <CardHeader>
          <CardTitle>Tips</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-[var(--muted-foreground)]">
          <p>
            WhatsApp tokens are never shown back to the browser after save. Use Settings later to
            rotate credentials. Your first listing and microsite publish unlock the public site at{" "}
            <code className="rounded bg-[var(--muted)] px-1">/site/{account.slug}</code>.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
