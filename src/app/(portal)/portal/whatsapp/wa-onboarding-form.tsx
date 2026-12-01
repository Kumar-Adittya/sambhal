"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

export function WhatsAppOnboardingForm({
  initial,
}: {
  initial: {
    phone_number_id: string;
    waba_id: string;
    display_number: string;
    mode: "demo" | "live";
    token_expires_at: string;
  };
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [form, setForm] = useState({
    access_token: "",
    webhook_verify_token: "",
    app_secret: "",
    phone_number_id: initial.phone_number_id,
    waba_id: initial.waba_id,
    display_number: initial.display_number,
    mode: initial.mode,
    token_expires_at: initial.token_expires_at
      ? initial.token_expires_at.slice(0, 16)
      : "",
  });

  async function save() {
    setPending(true);
    setMessage(null);
    try {
      const res = await fetch("/api/whatsapp/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          access_token: form.access_token || undefined,
          webhook_verify_token: form.webhook_verify_token || undefined,
          app_secret: form.app_secret || undefined,
          token_expires_at: form.token_expires_at
            ? new Date(form.token_expires_at).toISOString()
            : null,
        }),
      });
      const data = await res.json();
      setMessage(data.note || (res.ok ? "Saved." : data.error || "Save failed"));
      setForm((f) => ({ ...f, access_token: "", webhook_verify_token: "", app_secret: "" }));
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  async function test() {
    setPending(true);
    setMessage(null);
    try {
      const res = await fetch("/api/whatsapp/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "test" }),
      });
      const data = await res.json();
      setMessage(
        `${data.ok ? "OK" : "Failed"} (${data.mode}): ${data.message}${
          data.production_verified ? " · production verified" : ""
        }`,
      );
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  const field = (key: keyof typeof form, label: string, type = "text", hint?: string) => (
    <label className="block space-y-1 text-sm">
      <span>{label}</span>
      <input
        type={type}
        value={form[key]}
        onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
        className="w-full rounded-md border border-[var(--border)] bg-card px-3 py-2"
        autoComplete="off"
      />
      {hint && <span className="text-xs text-[var(--muted-foreground)]">{hint}</span>}
    </label>
  );

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        {field(
          "access_token",
          "Access token",
          "password",
          "Leave blank to keep existing encrypted token",
        )}
        {field(
          "webhook_verify_token",
          "Webhook verify token",
          "password",
          "Must match Meta webhook subscription",
        )}
        {field("app_secret", "App secret (optional)", "password")}
        {field("phone_number_id", "Business Phone Number ID")}
        {field("waba_id", "WhatsApp Business Account ID")}
        {field("display_number", "Display number")}
        {field("token_expires_at", "Token expiry", "datetime-local")}
        <label className="block space-y-1 text-sm">
          <span>Mode</span>
          <select
            value={form.mode}
            onChange={(e) =>
              setForm((f) => ({ ...f, mode: e.target.value as "demo" | "live" }))
            }
            className="w-full rounded-md border border-[var(--border)] bg-card px-3 py-2"
          >
            <option value="demo">Demo (simulate, never claim delivery)</option>
            <option value="live">Live (Cloud API)</option>
          </select>
        </label>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button disabled={pending} onClick={save}>
          Save credentials
        </Button>
        <Button disabled={pending} variant="secondary" onClick={test}>
          Test connection
        </Button>
      </div>
      {message && <p className="text-sm text-[var(--muted-foreground)]">{message}</p>}
    </div>
  );
}
