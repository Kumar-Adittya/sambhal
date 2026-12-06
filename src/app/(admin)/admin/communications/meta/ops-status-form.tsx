"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

type OpsStatus = {
  business_verification: string;
  app_review: string;
  access_verification: string;
  tech_provider_ready: boolean;
  production_enabled: boolean;
  note: string | null;
};

export function OpsStatusForm({ initial }: { initial: OpsStatus }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    setError(null);
    const fd = new FormData(e.currentTarget);
    const payload = {
      business_verification: String(fd.get("business_verification")),
      app_review: String(fd.get("app_review")),
      access_verification: String(fd.get("access_verification")),
      tech_provider_ready: fd.get("tech_provider_ready") === "on",
      production_enabled: fd.get("production_enabled") === "on",
      note: String(fd.get("note") || "").trim() || null,
    };
    try {
      const res = await fetch("/api/admin/whatsapp/meta/status", {
        method: "PATCH",
        headers: { "Content-Type": "application/json", "X-Requested-With": "sambhal" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(json.error || `save_failed_${res.status}`);
        return;
      }
      setMessage("Ops status saved. These flags are asserted by Super Admin — not Meta API proof.");
    } catch {
      setError("network_error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <p className="rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-xs">
        Asserted by ops — not Meta API proof. Never mark App Review / Tech Provider complete from
        local secrets alone.
      </p>
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="space-y-1">
          <Label htmlFor="business_verification">Business verification</Label>
          <select
            id="business_verification"
            name="business_verification"
            defaultValue={initial.business_verification}
            className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
          >
            <option value="BUSINESS_VERIFICATION_PENDING">Pending</option>
            <option value="BUSINESS_VERIFIED">Verified</option>
          </select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="app_review">App Review</Label>
          <select
            id="app_review"
            name="app_review"
            defaultValue={initial.app_review}
            className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
          >
            <option value="APP_REVIEW_PENDING">Pending</option>
            <option value="APP_REVIEW_COMPLETE">Complete</option>
          </select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="access_verification">Access verification</Label>
          <select
            id="access_verification"
            name="access_verification"
            defaultValue={initial.access_verification}
            className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
          >
            <option value="ACCESS_VERIFICATION_PENDING">Pending</option>
            <option value="ACCESS_VERIFICATION_COMPLETE">Complete</option>
          </select>
        </div>
      </div>
      <div className="flex flex-wrap gap-6 text-sm">
        <label className="inline-flex items-center gap-2">
          <input
            type="checkbox"
            name="tech_provider_ready"
            defaultChecked={initial.tech_provider_ready}
          />
          Tech Provider ready
        </label>
        <label className="inline-flex items-center gap-2">
          <input
            type="checkbox"
            name="production_enabled"
            defaultChecked={initial.production_enabled}
          />
          Production enabled
        </label>
      </div>
      <div className="space-y-1">
        <Label htmlFor="note">Note</Label>
        <input
          id="note"
          name="note"
          defaultValue={initial.note || ""}
          className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
        />
      </div>
      {error ? <p className="text-sm text-red-600">{error}</p> : null}
      {message ? <p className="text-sm text-emerald-700">{message}</p> : null}
      <Button type="submit" disabled={busy}>
        {busy ? "Saving…" : "Save ops statuses"}
      </Button>
    </form>
  );
}
