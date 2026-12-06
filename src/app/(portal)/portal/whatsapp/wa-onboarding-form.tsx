"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

declare global {
  interface Window {
    FB?: {
      init: (opts: Record<string, unknown>) => void;
      login: (
        cb: (response: { authResponse?: { code?: string } }) => void,
        opts: Record<string, unknown>,
      ) => void;
    };
    fbAsyncInit?: () => void;
  }
}

function randomVerifyToken() {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function WhatsAppOnboardingForm({
  initial,
  webhookUrl,
  statusHints,
  embeddedSignupAvailable = false,
  metaAppId = "",
  embeddedConfigId = "",
}: {
  initial: {
    phone_number_id: string;
    waba_id: string;
    display_number: string;
    mode: "demo" | "live";
    token_expires_at: string;
    templates_synced_at?: string | null;
    last_wa_error?: string | null;
  };
  webhookUrl: string;
  statusHints: {
    token_hint: string | null;
    webhook_verify_token_configured: boolean;
    app_secret_configured: boolean;
    token_expiring_soon: boolean;
  };
  embeddedSignupAvailable?: boolean;
  metaAppId?: string;
  embeddedConfigId?: string;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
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

  async function copyText(label: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(label);
      setTimeout(() => setCopied(null), 2000);
    } catch {
      setMessage("Could not copy — select the value manually.");
    }
  }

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
            : form.access_token
              ? undefined
              : form.token_expires_at === ""
                ? null
                : undefined,
        }),
      });
      const data = await res.json();
      const testNote = data.connection_test
        ? ` · test ${data.connection_test.ok ? "OK" : "failed"}`
        : "";
      setMessage(
        (data.note || (res.ok ? "Saved." : data.error || "Save failed")) + testNote,
      );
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

  async function syncTemplates() {
    setPending(true);
    setMessage(null);
    try {
      const res = await fetch("/api/whatsapp/templates/sync", { method: "POST" });
      const data = await res.json();
      setMessage(
        res.ok
          ? `Synced ${data.synced ?? 0} WhatsApp template(s) from Meta.`
          : data.error || "Template sync failed",
      );
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  function loadFbSdk(): Promise<void> {
    return new Promise((resolve, reject) => {
      if (window.FB) {
        resolve();
        return;
      }
      window.fbAsyncInit = () => {
        window.FB?.init({
          appId: metaAppId,
          autoLogAppEvents: true,
          xfbml: true,
          version: "v21.0",
        });
        resolve();
      };
      const existing = document.getElementById("facebook-jssdk");
      if (existing) {
        resolve();
        return;
      }
      const script = document.createElement("script");
      script.id = "facebook-jssdk";
      script.src = "https://connect.facebook.net/en_US/sdk.js";
      script.async = true;
      script.onerror = () => reject(new Error("fb_sdk_load_failed"));
      document.body.appendChild(script);
    });
  }

  async function startEmbeddedSignup() {
    if (!embeddedSignupAvailable || !metaAppId || !embeddedConfigId) {
      setMessage("Embedded Signup is not available for this workspace yet.");
      return;
    }
    setPending(true);
    setMessage(null);
    try {
      const startRes = await fetch("/api/whatsapp/embedded-signup/start", { method: "POST" });
      const startData = await startRes.json();
      if (!startRes.ok || !startData.state) {
        setMessage(startData.error || "Could not start Embedded Signup");
        return;
      }
      await loadFbSdk();
      await new Promise<void>((resolve) => {
        window.FB?.login(
          async (response) => {
            try {
              const code = response.authResponse?.code;
              if (!code) {
                setMessage("Embedded Signup cancelled or failed.");
                resolve();
                return;
              }
              const completeRes = await fetch("/api/whatsapp/embedded-signup/complete", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  state: startData.state,
                  code,
                  phone_number_id: form.phone_number_id || undefined,
                  waba_id: form.waba_id || undefined,
                  display_number: form.display_number || undefined,
                }),
              });
              const completeData = await completeRes.json();
              if (!completeRes.ok) {
                setMessage(completeData.error || "Embedded Signup complete failed");
              } else {
                setMessage(
                  `Connected via Embedded Signup${
                    completeData.connection?.ok ? " · connection OK" : " · connection pending"
                  }${
                    completeData.templates?.synced != null
                      ? ` · ${completeData.templates.synced} templates synced`
                      : ""
                  }`,
                );
                router.refresh();
              }
            } finally {
              resolve();
            }
          },
          {
            config_id: embeddedConfigId,
            response_type: "code",
            override_default_response_type: true,
            extras: { setup: {}, featureType: "", sessionInfoVersion: "3" },
          },
        );
      });
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Embedded Signup failed");
    } finally {
      setPending(false);
    }
  }

  const field = (
    key: keyof typeof form,
    label: string,
    type = "text",
    hint?: string,
  ) => (
    <label className="block space-y-1 text-sm">
      <span className="font-medium text-[var(--foreground)]">{label}</span>
      <input
        type={type}
        value={form[key]}
        onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
        className="w-full rounded-md border border-[var(--border)] bg-card px-3 py-2"
        autoComplete="off"
      />
      {hint ? <span className="text-xs text-[var(--muted-foreground)]">{hint}</span> : null}
    </label>
  );

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-[var(--border)] bg-[var(--muted)]/40 px-3 py-3 text-xs text-[var(--muted-foreground)]">
        <p className="font-medium text-[var(--foreground)]">Per-dealer configuration</p>
        <p className="mt-1">
          Access token, App secret, verify token, Phone number ID, and WABA ID are stored encrypted
          for this dealer only. Paste a new Meta token here when it expires — it applies immediately
          with no server redeploy. Each dealer can use their own Meta app.
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <code className="rounded bg-[var(--card)] px-2 py-1 text-[11px] text-[var(--foreground)]">
            {webhookUrl}
          </code>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={pending}
            onClick={() => copyText("webhook", webhookUrl)}
          >
            {copied === "webhook" ? "Copied" : "Copy webhook URL"}
          </Button>
        </div>
        <p className="mt-2">
          In Meta → WhatsApp → Configuration, set Callback URL to the webhook above, use this
          dealer&apos;s verify token, and subscribe to <strong>messages</strong>.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {field(
          "access_token",
          "Access token",
          "password",
          statusHints.token_hint
            ? `Saved token ${statusHints.token_hint}. Leave blank to keep it. Temporary Meta tokens last ~24h.`
            : "Paste from Meta API Setup. Leave blank to keep existing. Temporary tokens last ~24h.",
        )}
        <div className="space-y-1 text-sm">
          {field(
            "webhook_verify_token",
            "Webhook verify token",
            "password",
            statusHints.webhook_verify_token_configured
              ? "Configured for this dealer. Leave blank to keep, or generate a new one for Meta."
              : "Create a random token and paste the same value into Meta’s Verify token field.",
          )}
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={pending}
            onClick={() => {
              const token = randomVerifyToken();
              setForm((f) => ({ ...f, webhook_verify_token: token }));
              void copyText("verify", token);
            }}
          >
            {copied === "verify" ? "Generated + copied" : "Generate verify token"}
          </Button>
        </div>
        {field(
          "app_secret",
          "Meta App secret",
          "password",
          statusHints.app_secret_configured
            ? "Configured for this dealer (used to verify inbound webhooks). Leave blank to keep."
            : "From Meta App → Settings → Basic. Required for secure inbound webhooks for this dealer.",
        )}
        {field("phone_number_id", "Business Phone Number ID")}
        {field("waba_id", "WhatsApp Business Account ID")}
        {field("display_number", "Display number")}
        {field(
          "token_expires_at",
          "Token expiry",
          "datetime-local",
          statusHints.token_expiring_soon
            ? "Expiring soon — paste a new access token and Save."
            : "Optional. New tokens without a date default to ~23 hours.",
        )}
        <label className="block space-y-1 text-sm">
          <span className="font-medium text-[var(--foreground)]">Mode</span>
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
      {(initial.templates_synced_at || initial.last_wa_error) && (
        <p className="text-xs text-[var(--muted-foreground)]">
          {initial.templates_synced_at
            ? `Templates last synced: ${initial.templates_synced_at}`
            : null}
          {initial.last_wa_error ? ` · Last error: ${initial.last_wa_error}` : null}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button disabled={pending} onClick={save}>
          Save credentials
        </Button>
        <Button disabled={pending} variant="secondary" onClick={test}>
          Test connection
        </Button>
        <Button disabled={pending} variant="secondary" onClick={syncTemplates}>
          Sync templates
        </Button>
        {embeddedSignupAvailable ? (
          <Button disabled={pending} variant="secondary" onClick={startEmbeddedSignup}>
            Connect with Meta
          </Button>
        ) : null}
      </div>
      {message && <p className="text-sm text-[var(--muted-foreground)]">{message}</p>}
    </div>
  );
}
