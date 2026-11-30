"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatDateTime } from "@/lib/utils";

export type IntegrationCard = {
  code: string;
  name: string;
  website: string;
  defaultStrategy: string;
  apiAvailabilityNote: string;
  setupInstructions: string[];
  strategy: string;
  enabled: boolean;
  capabilities: Record<string, boolean>;
  account: {
    id: string;
    mode: string;
    connection_status: string;
    status_label: string;
    account_label: string | null;
    credentials_hint: string | null;
    api_available: boolean;
    can_publish: boolean;
    can_sync_leads: boolean;
    last_sync_at: string | null;
    last_error: string | null;
    setup_notes: string | null;
  };
};

function toneForStatus(label: string) {
  if (label === "Connected") return "success" as const;
  if (label === "Demo Mode") return "brand" as const;
  if (label === "Failed") return "danger" as const;
  if (label.includes("Pending") || label.includes("Awaiting")) return "warning" as const;
  return "default" as const;
}

export function IntegrationsClient({ portals }: { portals: IntegrationCard[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [creds, setCreds] = useState<Record<string, { email: string; apiKey: string }>>({});

  async function run(portalCode: string, action: "connect-demo" | "connect-live" | "disconnect") {
    setBusy(`${portalCode}:${action}`);
    setMessage(null);
    try {
      const body: Record<string, unknown> = {
        portal_code: portalCode,
        action: action === "disconnect" ? "disconnect" : "connect",
      };
      if (action === "connect-demo") body.mode = "demo";
      if (action === "connect-live") {
        body.mode = "live";
        const c = creds[portalCode] || { email: "", apiKey: "" };
        body.credentials = {
          email: c.email,
          api_key: c.apiKey,
          account_label: c.email || "partner account",
        };
      }
      const res = await fetch("/api/portal/integrations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Request failed");
      setMessage(
        action === "disconnect"
          ? `${portalCode} disconnected`
          : data.result?.message || "Updated",
      );
      router.refresh();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Failed");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-5">
      {message ? (
        <p className="rounded-md border border-[var(--line)] bg-[var(--surface-2)] px-3 py-2 text-sm">
          {message}
        </p>
      ) : null}

      <div className="grid gap-4 xl:grid-cols-2">
        {portals.map((portal) => {
          const c = creds[portal.code] || { email: "", apiKey: "" };
          return (
            <Card key={portal.code} className="overflow-hidden">
              <CardHeader className="space-y-3 border-b border-[var(--line)] bg-[var(--surface-2)]/40">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <CardTitle className="font-display text-2xl">{portal.name}</CardTitle>
                    <p className="mt-1 text-xs text-[var(--muted)]">
                      Strategy: {portal.strategy.replaceAll("_", " ")} ·{" "}
                      <a
                        href={portal.website}
                        target="_blank"
                        rel="noreferrer"
                        className="underline"
                      >
                        portal site
                      </a>
                    </p>
                  </div>
                  <Badge tone={toneForStatus(portal.account.status_label)}>
                    {portal.account.status_label}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-4 pt-4 text-sm">
                <div className="grid gap-2 sm:grid-cols-2">
                  <div>
                    <p className="text-[var(--muted)]">API availability</p>
                    <p className="font-medium">
                      {portal.account.api_available ? "Available (partner)" : "Not live"}
                    </p>
                  </div>
                  <div>
                    <p className="text-[var(--muted)]">Account</p>
                    <p className="font-medium">
                      {portal.account.account_label ||
                        portal.account.credentials_hint ||
                        "—"}
                    </p>
                  </div>
                  <div>
                    <p className="text-[var(--muted)]">Publish permission</p>
                    <p className="font-medium">
                      {portal.account.can_publish ? "Enabled" : "Disabled / pending"}
                    </p>
                  </div>
                  <div>
                    <p className="text-[var(--muted)]">Lead sync permission</p>
                    <p className="font-medium">
                      {portal.account.can_sync_leads ? "Enabled" : "Disabled"}
                    </p>
                  </div>
                  <div>
                    <p className="text-[var(--muted)]">Last sync</p>
                    <p className="font-medium">
                      {portal.account.last_sync_at
                        ? formatDateTime(portal.account.last_sync_at)
                        : "Never"}
                    </p>
                  </div>
                  <div>
                    <p className="text-[var(--muted)]">Mode</p>
                    <p className="font-medium capitalize">{portal.account.mode}</p>
                  </div>
                </div>

                <p className="rounded-md bg-[var(--brand-soft)]/50 px-3 py-2 text-xs leading-relaxed text-[var(--brand)]">
                  {portal.apiAvailabilityNote}
                </p>

                {portal.account.last_error ? (
                  <p className="rounded-md bg-red-50 px-3 py-2 text-xs text-red-700">
                    Integration error: {portal.account.last_error}
                  </p>
                ) : null}

                <details className="rounded-md border border-[var(--line)] px-3 py-2">
                  <summary className="cursor-pointer font-medium">Setup instructions</summary>
                  <ol className="mt-2 list-decimal space-y-1 pl-4 text-xs text-[var(--muted)]">
                    {portal.setupInstructions.map((step) => (
                      <li key={step}>{step}</li>
                    ))}
                  </ol>
                  <p className="mt-2 text-xs text-[var(--muted)]">
                    Webhook: <code>/api/webhooks/portals/{portal.code}</code>
                  </p>
                </details>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor={`${portal.code}-email`}>Partner account email</Label>
                    <Input
                      id={`${portal.code}-email`}
                      value={c.email}
                      onChange={(e) =>
                        setCreds((prev) => ({
                          ...prev,
                          [portal.code]: { ...c, email: e.target.value },
                        }))
                      }
                      placeholder="broker@agency.in"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor={`${portal.code}-key`}>API / feed key</Label>
                    <Input
                      id={`${portal.code}-key`}
                      type="password"
                      value={c.apiKey}
                      onChange={(e) =>
                        setCreds((prev) => ({
                          ...prev,
                          [portal.code]: { ...c, apiKey: e.target.value },
                        }))
                      }
                      placeholder="stored encrypted server-side"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    disabled={busy !== null}
                    onClick={() => run(portal.code, "connect-demo")}
                  >
                    {busy === `${portal.code}:connect-demo` ? "Connecting…" : "Use Demo Mode"}
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={busy !== null}
                    onClick={() => run(portal.code, "connect-live")}
                  >
                    {busy === `${portal.code}:connect-live`
                      ? "Saving…"
                      : "Save credentials (Pending Approval)"}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy !== null}
                    onClick={() => run(portal.code, "disconnect")}
                  >
                    Disconnect
                  </Button>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
