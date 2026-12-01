"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  MICROSITE_TEMPLATE_THEMES,
  MicrositeTemplateMiniPreview,
  MicrositeTemplatePreviewButton,
  MicrositeTemplatePreviewModal,
} from "@/components/portal/microsite-template-preview";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Props = {
  step: number;
  completed: boolean;
  profile: Record<string, string>;
  config: Record<string, string>;
  wa: Record<string, string | boolean>;
  microsite: Record<string, string | boolean>;
  listingCount: number;
  slug: string;
};

function splitCsv(value: string) {
  return value
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

export function OnboardingWizard(props: Props) {
  const router = useRouter();
  const [step, setStep] = useState(props.step);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previewTemplateId, setPreviewTemplateId] = useState<string | null>(null);
  const [profile, setProfile] = useState(props.profile);
  const [config, setConfig] = useState(props.config);
  const [wa, setWa] = useState(props.wa);
  const [microsite, setMicrosite] = useState(props.microsite);
  const [listing, setListing] = useState({
    property_code: "ONB-001",
    title: "",
    property_type: "Apartment",
    listing_type: "sell",
    category: "residential",
    city: props.profile.city || "",
    locality: "",
    price: "",
    bhk: "2",
    description: "",
  });

  async function save(nextStep: number, complete = false) {
    setPending(true);
    setError(null);
    try {
      const body: Record<string, unknown> = { step: nextStep, complete };
      if (step === 1) body.profile = profile;
      if (step === 2) {
        body.config = {
          business_type: config.business_type,
          cities_served: splitCsv(config.cities_served),
          localities_served: splitCsv(config.localities_served),
          property_segments: splitCsv(config.property_segments),
          languages: splitCsv(config.languages),
        };
      }
      if (step === 3) body.wa = wa;
      if (step === 4 && listing.title) body.listing = { ...listing, price: Number(listing.price || 0) };
      if (step === 5) body.microsite = microsite;
      if (step === 6) body.microsite = { ...microsite, published: true };

      const res = await fetch("/api/onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(typeof data.error === "string" ? data.error : "Save failed");
        return;
      }
      setStep(nextStep);
      router.refresh();
      if (complete) router.push("/portal");
    } catch {
      setError("Network error");
    } finally {
      setPending(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          {step === 1 && "Business profile"}
          {step === 2 && "Service areas"}
          {step === 3 && "WhatsApp setup"}
          {step === 4 && "First listing"}
          {step === 5 && "Microsite branding"}
          {step === 6 && "Review & go live"}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {step === 1 && (
          <div className="grid gap-3 sm:grid-cols-2">
            {(
              [
                ["business_name", "Business name"],
                ["owner_name", "Owner name"],
                ["mobile", "Mobile"],
                ["whatsapp_number", "WhatsApp"],
                ["email", "Email"],
                ["city", "City"],
                ["business_address", "Address"],
                ["maps_url", "Maps URL"],
              ] as const
            ).map(([key, label]) => (
              <div key={key} className="space-y-1.5">
                <Label htmlFor={key}>{label}</Label>
                <Input
                  id={key}
                  value={profile[key] || ""}
                  onChange={(e) => setProfile({ ...profile, [key]: e.target.value })}
                />
              </div>
            ))}
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="description">Description</Label>
              <textarea
                id="description"
                rows={3}
                value={profile.description || ""}
                onChange={(e) => setProfile({ ...profile, description: e.target.value })}
                className="w-full rounded-md border border-[var(--border)] bg-card px-3 py-2 text-sm"
              />
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="grid gap-3 sm:grid-cols-2">
            {(
              [
                ["business_type", "Business type"],
                ["cities_served", "Cities (comma-separated)"],
                ["localities_served", "Localities"],
                ["property_segments", "Segments"],
                ["languages", "Languages"],
              ] as const
            ).map(([key, label]) => (
              <div key={key} className="space-y-1.5 sm:col-span-2">
                <Label htmlFor={key}>{label}</Label>
                <Input
                  id={key}
                  value={config[key] || ""}
                  onChange={(e) => setConfig({ ...config, [key]: e.target.value })}
                />
              </div>
            ))}
          </div>
        )}

        {step === 3 && (
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="display_number">Display WhatsApp number</Label>
              <Input
                id="display_number"
                value={String(wa.display_number || "")}
                onChange={(e) => setWa({ ...wa, display_number: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="welcome_message">Welcome message</Label>
              <textarea
                id="welcome_message"
                rows={3}
                value={String(wa.welcome_message || "")}
                onChange={(e) => setWa({ ...wa, welcome_message: e.target.value })}
                className="w-full rounded-md border border-[var(--border)] bg-card px-3 py-2 text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="access_token">Access token (stored encrypted, never echoed)</Label>
              <Input
                id="access_token"
                type="password"
                placeholder="Paste Meta token to update"
                onChange={(e) => setWa({ ...wa, access_token: e.target.value })}
              />
            </div>
            <div className="grid gap-2 sm:grid-cols-2 text-sm">
              {(
                [
                  "auto_replies",
                  "lead_qualification",
                  "appointment_booking",
                  "callback_management",
                  "quotation_automation",
                ] as const
              ).map((key) => (
                <label key={key} className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={Boolean(wa[key])}
                    onChange={(e) => setWa({ ...wa, [key]: e.target.checked })}
                  />
                  {key.replace(/_/g, " ")}
                </label>
              ))}
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-3">
            <p className="text-sm text-[var(--muted-foreground)]">
              You already have {props.listingCount} listing(s). Add another optional starter property.
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Code</Label>
                <Input
                  value={listing.property_code}
                  onChange={(e) => setListing({ ...listing, property_code: e.target.value })}
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Title</Label>
                <Input
                  value={listing.title}
                  onChange={(e) => setListing({ ...listing, title: e.target.value })}
                  placeholder="Leave blank to skip"
                />
              </div>
              <div className="space-y-1.5">
                <Label>City</Label>
                <Input
                  value={listing.city}
                  onChange={(e) => setListing({ ...listing, city: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Locality</Label>
                <Input
                  value={listing.locality}
                  onChange={(e) => setListing({ ...listing, locality: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Price</Label>
                <Input
                  type="number"
                  value={listing.price}
                  onChange={(e) => setListing({ ...listing, price: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>BHK</Label>
                <Input
                  value={listing.bhk}
                  onChange={(e) => setListing({ ...listing, bhk: e.target.value })}
                />
              </div>
            </div>
          </div>
        )}

        {step === 5 && (
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Template</Label>
              <p className="text-xs text-[var(--muted-foreground)]">
                Use the eye icon to preview style and theme before choosing.
              </p>
              <div className="mt-2 grid gap-3 sm:grid-cols-3">
                {MICROSITE_TEMPLATE_THEMES.map((t) => (
                  <div
                    key={t.id}
                    className={`relative rounded-xl border p-3 text-left ${
                      String(microsite.template_id) === t.id
                        ? "border-[var(--primary)] bg-[var(--brand-soft)]"
                        : "border-[var(--border)] bg-card"
                    }`}
                  >
                    <div className="absolute right-2 top-2 z-10">
                      <MicrositeTemplatePreviewButton
                        templateId={t.id}
                        onPreview={setPreviewTemplateId}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => setMicrosite({ ...microsite, template_id: t.id })}
                      className="w-full pr-10 text-left"
                    >
                      <MicrositeTemplateMiniPreview templateId={t.id} />
                      <p className="mt-3 font-semibold">{t.name}</p>
                      <p className="mt-1 text-xs text-[var(--muted-foreground)]">{t.blurb}</p>
                    </button>
                  </div>
                ))}
              </div>
              {previewTemplateId && (
                <MicrositeTemplatePreviewModal
                  templateId={previewTemplateId}
                  onClose={() => setPreviewTemplateId(null)}
                  onUse={() => {
                    setMicrosite({ ...microsite, template_id: previewTemplateId });
                    setPreviewTemplateId(null);
                  }}
                />
              )}
            </div>
            <div className="space-y-1.5">
              <Label>Primary color</Label>
              <Input
                value={String(microsite.primary_color || "")}
                onChange={(e) => setMicrosite({ ...microsite, primary_color: e.target.value })}
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Hero title</Label>
              <Input
                value={String(microsite.hero_title || "")}
                onChange={(e) => setMicrosite({ ...microsite, hero_title: e.target.value })}
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Hero subtitle</Label>
              <Input
                value={String(microsite.hero_subtitle || "")}
                onChange={(e) => setMicrosite({ ...microsite, hero_subtitle: e.target.value })}
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label>About</Label>
              <textarea
                rows={3}
                value={String(microsite.about_text || "")}
                onChange={(e) => setMicrosite({ ...microsite, about_text: e.target.value })}
                className="w-full rounded-md border border-[var(--border)] bg-card px-3 py-2 text-sm"
              />
            </div>
          </div>
        )}

        {step === 6 && (
          <div className="space-y-3 text-sm">
            <p>
              Going live publishes your microsite at{" "}
              <strong>/site/{props.slug}</strong> and activates the dealer account.
            </p>
            <ul className="list-disc space-y-1 pl-5 text-[var(--muted-foreground)]">
              <li>Profile: {profile.business_name}</li>
              <li>Listings: {props.listingCount}</li>
              <li>Template: {String(microsite.template_id)}</li>
              <li>WhatsApp: {String(wa.display_number || "not set")}</li>
            </ul>
          </div>
        )}

        {error && <p className="text-sm text-destructive">{error}</p>}

        <div className="flex flex-wrap gap-2 pt-2">
          {step > 1 && (
            <Button type="button" variant="outline" disabled={pending} onClick={() => setStep(step - 1)}>
              Back
            </Button>
          )}
          {step < 6 && (
            <Button type="button" disabled={pending} onClick={() => save(step + 1)}>
              {pending ? "Saving…" : "Save & continue"}
            </Button>
          )}
          {step === 6 && (
            <Button type="button" disabled={pending} onClick={() => save(6, true)}>
              {pending ? "Publishing…" : "Complete onboarding"}
            </Button>
          )}
          {props.completed && step < 6 && (
            <Button type="button" variant="secondary" disabled={pending} onClick={() => save(step)}>
              Save step
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
