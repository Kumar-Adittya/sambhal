"use client";

import { ApiForm } from "@/components/portal/forms";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Profile = {
  business_name: string;
  owner_name: string;
  mobile: string;
  whatsapp_number: string;
  email: string;
  city: string;
  business_address: string;
  description: string;
  maps_url: string;
  onboarding_step: number;
  onboarding_completed: boolean;
};

export function SettingsProfileForm({ profile }: { profile: Profile }) {
  return (
    <ApiForm
      action="/api/onboarding"
      method="POST"
      submitLabel="Save profile"
      body={() => {
        const get = (id: string) =>
          (document.getElementById(id) as HTMLInputElement | HTMLTextAreaElement | null)?.value ||
          "";
        return {
          step: profile.onboarding_step,
          complete: profile.onboarding_completed,
          profile: {
            business_name: get("business_name"),
            owner_name: get("owner_name"),
            mobile: get("mobile"),
            whatsapp_number: get("whatsapp_number"),
            email: get("email"),
            city: get("city"),
            business_address: get("business_address"),
            description: get("description"),
            maps_url: get("maps_url"),
          },
        };
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="business_name">Business name</Label>
          <Input id="business_name" name="business_name" defaultValue={profile.business_name} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="owner_name">Owner</Label>
          <Input id="owner_name" name="owner_name" defaultValue={profile.owner_name} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="mobile">Mobile</Label>
          <Input id="mobile" name="mobile" defaultValue={profile.mobile} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="whatsapp_number">WhatsApp</Label>
          <Input
            id="whatsapp_number"
            name="whatsapp_number"
            defaultValue={profile.whatsapp_number}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="email">Email</Label>
          <Input id="email" name="email" defaultValue={profile.email} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="city">City</Label>
          <Input id="city" name="city" defaultValue={profile.city} />
        </div>
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="business_address">Address</Label>
          <Input
            id="business_address"
            name="business_address"
            defaultValue={profile.business_address}
          />
        </div>
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="maps_url">Maps URL</Label>
          <Input id="maps_url" name="maps_url" defaultValue={profile.maps_url} />
        </div>
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="description">Description</Label>
          <textarea
            id="description"
            name="description"
            rows={3}
            defaultValue={profile.description}
            className="w-full rounded-md border border-[var(--border)] bg-white px-3 py-2 text-sm"
          />
        </div>
      </div>
    </ApiForm>
  );
}
