"use client";

import { useState } from "react";
import { DEFAULT_WA_GRAPH_VERSION } from "@/lib/whatsapp/graph-version";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type PublicConfig = {
  meta_app_id: string | null;
  embedded_signup_config_id: string | null;
  graph_api_version: string;
  oauth_redirect_url: string | null;
  webhook_callback_path: string;
  required_permissions: string[];
  precedence_policy?: "env_first" | "db_first";
  sources?: {
    meta_app_id: string;
    meta_app_secret: string;
    whatsapp_app_secret: string;
    webhook_verify_token: string;
    embedded_signup_config_id: string;
  };
  secrets: {
    meta_app_secret: { configured: boolean; hint: string | null; source?: string };
    whatsapp_app_secret: { configured: boolean; hint: string | null; source?: string };
    webhook_verify_token: { configured: boolean; hint: string | null; source?: string };
  };
};

export function MetaConfigForm({ initial }: { initial: PublicConfig }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    setError(null);
    const fd = new FormData(e.currentTarget);
    const payload: Record<string, unknown> = {
      meta_app_id: String(fd.get("meta_app_id") || "").trim() || null,
      embedded_signup_config_id:
        String(fd.get("embedded_signup_config_id") || "").trim() || null,
      graph_api_version: String(fd.get("graph_api_version") || "").trim() || null,
      oauth_redirect_url: String(fd.get("oauth_redirect_url") || "").trim() || null,
      webhook_callback_path:
        String(fd.get("webhook_callback_path") || "").trim() || "/api/webhooks/whatsapp",
      required_permissions: String(fd.get("required_permissions") || "")
        .split(/[\n,]+/)
        .map((s) => s.trim())
        .filter(Boolean),
    };
    const metaSecret = String(fd.get("meta_app_secret") || "").trim();
    const waSecret = String(fd.get("whatsapp_app_secret") || "").trim();
    const verify = String(fd.get("webhook_verify_token") || "").trim();
    if (metaSecret) payload.meta_app_secret = metaSecret;
    if (waSecret) payload.whatsapp_app_secret = waSecret;
    if (verify) payload.webhook_verify_token = verify;

    try {
      const res = await fetch("/api/admin/whatsapp/meta/config", {
        method: "PATCH",
        headers: { "Content-Type": "application/json", "X-Requested-With": "sambhal" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string; ok?: boolean };
      if (!res.ok) {
        setError(json.error || `save_failed_${res.status}`);
        return;
      }
      setMessage("Platform Meta config saved. Secrets are stored encrypted; blank secret fields were left unchanged.");
      e.currentTarget.querySelectorAll<HTMLInputElement>('input[type="password"]').forEach((el) => {
        el.value = "";
      });
    } catch {
      setError("network_error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="meta_app_id">Meta App ID</Label>
          <Input
            id="meta_app_id"
            name="meta_app_id"
            defaultValue={initial.meta_app_id || ""}
            autoComplete="off"
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="embedded_signup_config_id">Embedded Signup config ID</Label>
          <Input
            id="embedded_signup_config_id"
            name="embedded_signup_config_id"
            defaultValue={initial.embedded_signup_config_id || ""}
            autoComplete="off"
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="graph_api_version">Graph API version</Label>
          <Input
            id="graph_api_version"
            name="graph_api_version"
            defaultValue={initial.graph_api_version || DEFAULT_WA_GRAPH_VERSION}
            autoComplete="off"
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="webhook_callback_path">Webhook callback path</Label>
          <Input
            id="webhook_callback_path"
            name="webhook_callback_path"
            defaultValue={initial.webhook_callback_path || "/api/webhooks/whatsapp"}
            autoComplete="off"
          />
        </div>
        <div className="space-y-1 sm:col-span-2">
          <Label htmlFor="oauth_redirect_url">OAuth redirect URL (display)</Label>
          <Input
            id="oauth_redirect_url"
            name="oauth_redirect_url"
            defaultValue={initial.oauth_redirect_url || ""}
            autoComplete="off"
          />
        </div>
        <div className="space-y-1 sm:col-span-2">
          <Label htmlFor="required_permissions">Required permissions (comma or newline)</Label>
          <Input
            id="required_permissions"
            name="required_permissions"
            defaultValue={(initial.required_permissions || []).join(", ")}
            autoComplete="off"
          />
        </div>
      </div>

      <p className="text-xs text-[var(--muted-foreground)]">
        Precedence: <strong>{initial.precedence_policy || "db_first"}</strong>
        {" · "}
        Production-like runtimes prefer environment when set (avoids stale DB secrets). Leave
        secret fields blank to keep existing DB values. Hints (never plaintext): Meta{" "}
        {initial.secrets.meta_app_secret.hint || "—"} (
        {initial.secrets.meta_app_secret.source || initial.sources?.meta_app_secret || "—"}) · WA{" "}
        {initial.secrets.whatsapp_app_secret.hint || "—"} (
        {initial.secrets.whatsapp_app_secret.source ||
          initial.sources?.whatsapp_app_secret ||
          "—"}) · Verify {initial.secrets.webhook_verify_token.hint || "—"} (
        {initial.secrets.webhook_verify_token.source ||
          initial.sources?.webhook_verify_token ||
          "—"}
        ).
      </p>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="space-y-1">
          <Label htmlFor="meta_app_secret">Meta App Secret</Label>
          <Input
            id="meta_app_secret"
            name="meta_app_secret"
            type="password"
            placeholder={initial.secrets.meta_app_secret.configured ? "•••• leave blank to keep" : ""}
            autoComplete="new-password"
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="whatsapp_app_secret">WhatsApp App Secret (webhook HMAC)</Label>
          <Input
            id="whatsapp_app_secret"
            name="whatsapp_app_secret"
            type="password"
            placeholder={
              initial.secrets.whatsapp_app_secret.configured ? "•••• leave blank to keep" : ""
            }
            autoComplete="new-password"
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="webhook_verify_token">Webhook verify token</Label>
          <Input
            id="webhook_verify_token"
            name="webhook_verify_token"
            type="password"
            placeholder={
              initial.secrets.webhook_verify_token.configured ? "•••• leave blank to keep" : ""
            }
            autoComplete="new-password"
          />
        </div>
      </div>

      {error ? <p className="text-sm text-red-600">{error}</p> : null}
      {message ? <p className="text-sm text-emerald-700">{message}</p> : null}

      <Button type="submit" disabled={busy}>
        {busy ? "Saving…" : "Save platform config"}
      </Button>
    </form>
  );
}
