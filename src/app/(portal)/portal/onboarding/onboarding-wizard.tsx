"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

const STEPS = [
  "Business profile",
  "Segments & cities",
  "WhatsApp setup",
  "Microsite",
  "First listing",
  "Review & launch",
];

type WizardProps = {
  initialStep: number;
  profile: Record<string, unknown> | null;
  config: Record<string, unknown> | null;
  wa: Record<string, unknown> | null;
  microsite: Record<string, unknown> | null;
  listingCount: number;
  slug: string;
};

export function OnboardingWizard(props: WizardProps) {
  const router = useRouter();
  const [step, setStep] = useState(Math.min(Math.max(props.initialStep || 1, 1), 6));
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<string | null>(null);

  const save = (payload: Record<string, unknown>, nextStep: number, complete = false) => {
    setMessage(null);
    start(async () => {
      const res = await fetch("/api/onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, step: nextStep, complete }),
      });
      if (!res.ok) {
        setMessage("Could not save progress");
        return;
      }
      setStep(nextStep);
      setMessage(complete ? "Onboarding complete" : "Progress saved");
      router.refresh();
      if (complete) router.push("/portal");
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        {STEPS.map((label, i) => {
          const n = i + 1;
          return (
            <button
              key={label}
              type="button"
              onClick={() => setStep(n)}
              className={`rounded-md px-3 py-1.5 text-xs md:text-sm ${
                step === n
                  ? "bg-[var(--primary)] text-white"
                  : n < step
                    ? "bg-[var(--brand-soft)] text-[var(--primary)]"
                    : "border border-[var(--border)] bg-card text-[var(--muted-foreground)]"
              }`}
            >
              {n}. {label}
            </button>
          );
        })}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="font-display">
            Step {step}: {STEPS[step - 1]}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {step === 1 && (
            <form
              className="grid gap-3 md:grid-cols-2"
              onSubmit={(e) => {
                e.preventDefault();
                const fd = new FormData(e.currentTarget);
                save(
                  {
                    profile: {
                      business_name: fd.get("business_name"),
                      owner_name: fd.get("owner_name"),
                      mobile: fd.get("mobile"),
                      whatsapp_number: fd.get("whatsapp_number"),
                      email: fd.get("email"),
                      city: fd.get("city"),
                      business_address: fd.get("business_address"),
                      description: fd.get("description"),
                    },
                  },
                  2,
                );
              }}
            >
              <Field label="Business name" name="business_name" defaultValue={String(props.profile?.business_name || "")} required />
              <Field label="Owner name" name="owner_name" defaultValue={String(props.profile?.owner_name || "")} required />
              <Field label="Mobile" name="mobile" defaultValue={String(props.profile?.mobile || "")} required />
              <Field label="WhatsApp" name="whatsapp_number" defaultValue={String(props.profile?.whatsapp_number || "")} />
              <Field label="Email" name="email" defaultValue={String(props.profile?.email || "")} />
              <Field label="City" name="city" defaultValue={String(props.profile?.city || "")} />
              <div className="md:col-span-2">
                <Field label="Address" name="business_address" defaultValue={String(props.profile?.business_address || "")} />
              </div>
              <div className="md:col-span-2">
                <Label htmlFor="description">Description</Label>
                <textarea
                  id="description"
                  name="description"
                  rows={3}
                  defaultValue={String(props.profile?.description || "")}
                  className="mt-1 w-full rounded-md border border-[var(--border)] px-3 py-2 text-sm"
                />
              </div>
              <div className="md:col-span-2">
                <Button type="submit" disabled={pending}>Save & continue</Button>
              </div>
            </form>
          )}

          {step === 2 && (
            <form
              className="grid gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                const fd = new FormData(e.currentTarget);
                save(
                  {
                    config: {
                      business_type: fd.get("business_type"),
                      property_segments: String(fd.get("property_segments") || "")
                        .split(",")
                        .map((s) => s.trim())
                        .filter(Boolean),
                      cities_served: String(fd.get("cities_served") || "")
                        .split(",")
                        .map((s) => s.trim())
                        .filter(Boolean),
                      listing_intents: String(fd.get("listing_intents") || "")
                        .split(",")
                        .map((s) => s.trim())
                        .filter(Boolean),
                    },
                  },
                  3,
                );
              }}
            >
              <div>
                <Label htmlFor="business_type">Business type</Label>
                <select
                  id="business_type"
                  name="business_type"
                  defaultValue={String(props.config?.business_type || "agency")}
                  className="mt-1 flex h-10 w-full rounded-md border border-[var(--border)] px-3 text-sm"
                >
                  <option value="individual">Individual</option>
                  <option value="agency">Agency</option>
                  <option value="builder">Builder</option>
                </select>
              </div>
              <Field
                label="Property segments (comma separated)"
                name="property_segments"
                defaultValue={Array.isArray(props.config?.property_segments) ? (props.config?.property_segments as string[]).join(", ") : "residential, commercial"}
              />
              <Field
                label="Cities served"
                name="cities_served"
                defaultValue={Array.isArray(props.config?.cities_served) ? (props.config?.cities_served as string[]).join(", ") : String(props.profile?.city || "")}
              />
              <Field
                label="Listing intents"
                name="listing_intents"
                defaultValue={Array.isArray(props.config?.listing_intents) ? (props.config?.listing_intents as string[]).join(", ") : "sell, rent"}
              />
              <Button type="submit" disabled={pending}>Save & continue</Button>
            </form>
          )}

          {step === 3 && (
            <form
              className="grid gap-3 md:grid-cols-2"
              onSubmit={(e) => {
                e.preventDefault();
                const fd = new FormData(e.currentTarget);
                // access_token goes to server only; never rendered back
                save(
                  {
                    wa: {
                      display_number: fd.get("display_number"),
                      welcome_message: fd.get("welcome_message"),
                      auto_replies: fd.get("auto_replies") === "on",
                      connection_status: "pending",
                      access_token: String(fd.get("access_token") || "") || undefined,
                    },
                  },
                  4,
                );
              }}
            >
              <Field label="WhatsApp display number" name="display_number" defaultValue={String(props.wa?.display_number || "")} />
              <div>
                <Label htmlFor="access_token">Access token (stored server-side only)</Label>
                <Input id="access_token" name="access_token" type="password" autoComplete="off" placeholder="Paste token — never shown again" />
              </div>
              <div className="md:col-span-2">
                <Label htmlFor="welcome_message">Welcome message</Label>
                <textarea
                  id="welcome_message"
                  name="welcome_message"
                  rows={3}
                  defaultValue={String(props.wa?.welcome_message || "Hi! Thanks for reaching out. How can I help you find a property today?")}
                  className="mt-1 w-full rounded-md border border-[var(--border)] px-3 py-2 text-sm"
                />
              </div>
              <label className="flex items-center gap-2 text-sm md:col-span-2">
                <input type="checkbox" name="auto_replies" defaultChecked={props.wa?.auto_replies !== false} />
                Enable auto-replies
              </label>
              <div className="md:col-span-2">
                <Button type="submit" disabled={pending}>Save & continue</Button>
              </div>
            </form>
          )}

          {step === 4 && (
            <form
              className="grid gap-3 md:grid-cols-2"
              onSubmit={(e) => {
                e.preventDefault();
                const fd = new FormData(e.currentTarget);
                save(
                  {
                    microsite: {
                      template_id: fd.get("template_id"),
                      primary_color: fd.get("primary_color"),
                      accent_color: fd.get("accent_color"),
                      hero_title: fd.get("hero_title"),
                      hero_subtitle: fd.get("hero_subtitle"),
                      about_text: fd.get("about_text"),
                      published: false,
                    },
                  },
                  5,
                );
              }}
            >
              <div>
                <Label htmlFor="template_id">Template</Label>
                <select
                  id="template_id"
                  name="template_id"
                  defaultValue={String(props.microsite?.template_id || "luxury")}
                  className="mt-1 flex h-10 w-full rounded-md border border-[var(--border)] px-3 text-sm"
                >
                  <option value="luxury">Luxury</option>
                  <option value="marketplace">Marketplace</option>
                  <option value="professional">Professional</option>
                </select>
              </div>
              <Field label="Primary color" name="primary_color" defaultValue={String(props.microsite?.primary_color || "#0F3D2E")} />
              <Field label="Accent color" name="accent_color" defaultValue={String(props.microsite?.accent_color || "#C45C26")} />
              <Field label="Hero title" name="hero_title" defaultValue={String(props.microsite?.hero_title || "")} />
              <div className="md:col-span-2">
                <Field label="Hero subtitle" name="hero_subtitle" defaultValue={String(props.microsite?.hero_subtitle || "")} />
              </div>
              <div className="md:col-span-2">
                <Label htmlFor="about_text">About</Label>
                <textarea
                  id="about_text"
                  name="about_text"
                  rows={3}
                  defaultValue={String(props.microsite?.about_text || "")}
                  className="mt-1 w-full rounded-md border border-[var(--border)] px-3 py-2 text-sm"
                />
              </div>
              <div className="md:col-span-2">
                <Button type="submit" disabled={pending}>Save & continue</Button>
              </div>
            </form>
          )}

          {step === 5 && (
            <form
              className="grid gap-3 md:grid-cols-2"
              onSubmit={(e) => {
                e.preventDefault();
                const fd = new FormData(e.currentTarget);
                save(
                  {
                    listing: {
                      property_code: fd.get("property_code"),
                      title: fd.get("title"),
                      property_type: fd.get("property_type"),
                      listing_type: fd.get("listing_type"),
                      city: fd.get("city"),
                      locality: fd.get("locality"),
                      price: Number(fd.get("price") || 0),
                      bhk: fd.get("bhk") ? Number(fd.get("bhk")) : null,
                      description: fd.get("description"),
                    },
                  },
                  6,
                );
              }}
            >
              <p className="md:col-span-2 text-sm text-[var(--muted-foreground)]">
                Current inventory: {props.listingCount} listing(s). Add one more or skip with a sample.
              </p>
              <Field label="Code" name="property_code" defaultValue={`ONB-${Date.now().toString().slice(-5)}`} required />
              <Field label="Title" name="title" defaultValue="Sample 3BHK Apartment" required />
              <Field label="Type" name="property_type" defaultValue="Apartment" />
              <div>
                <Label htmlFor="listing_type">Intent</Label>
                <select id="listing_type" name="listing_type" defaultValue="sell" className="mt-1 flex h-10 w-full rounded-md border border-[var(--border)] px-3 text-sm">
                  <option value="sell">Sell</option>
                  <option value="rent">Rent</option>
                </select>
              </div>
              <Field label="City" name="city" defaultValue={String(props.profile?.city || "")} required />
              <Field label="Locality" name="locality" defaultValue="" required />
              <Field label="Price" name="price" defaultValue="8500000" />
              <Field label="BHK" name="bhk" defaultValue="3" />
              <div className="md:col-span-2">
                <Label htmlFor="description">Description</Label>
                <textarea id="description" name="description" rows={3} className="mt-1 w-full rounded-md border border-[var(--border)] px-3 py-2 text-sm" defaultValue="Well-lit home with balcony and covered parking." />
              </div>
              <div className="md:col-span-2 flex gap-2">
                <Button type="submit" disabled={pending}>Save listing & continue</Button>
                <Button type="button" variant="outline" disabled={pending} onClick={() => save({}, 6)}>
                  Skip
                </Button>
              </div>
            </form>
          )}

          {step === 6 && (
            <div className="space-y-4">
              <p className="text-sm text-[var(--muted-foreground)]">
                Review complete. Launch activates your dealer account and publishes the microsite at /site/
                {props.slug}.
              </p>
              <ul className="list-disc space-y-1 pl-5 text-sm">
                <li>Business: {String(props.profile?.business_name || "—")}</li>
                <li>WhatsApp: {String(props.wa?.display_number || "not set")}</li>
                <li>Template: {String(props.microsite?.template_id || "luxury")}</li>
                <li>Listings: {props.listingCount}</li>
                <li>Preview: /site/{props.slug}</li>
              </ul>
              <div className="flex gap-2">
                <Button disabled={pending} onClick={() => save({}, 6, true)}>
                  Complete onboarding
                </Button>
                <Button variant="outline" onClick={() => setStep(1)}>
                  Back to start
                </Button>
              </div>
            </div>
          )}

          {message ? <p className="mt-4 text-sm text-[var(--primary)]">{message}</p> : null}
        </CardContent>
      </Card>
    </div>
  );
}

function Field({
  label,
  name,
  defaultValue,
  required,
}: {
  label: string;
  name: string;
  defaultValue?: string;
  required?: boolean;
}) {
  return (
    <div>
      <Label htmlFor={name}>{label}</Label>
      <Input id={name} name={name} defaultValue={defaultValue} required={required} className="mt-1" />
    </div>
  );
}
