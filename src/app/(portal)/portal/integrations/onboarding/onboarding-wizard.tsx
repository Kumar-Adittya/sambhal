"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { PortalCapabilityMatrix } from "@/lib/integrations/portals/capability-registry";
import { PORTAL_CODES, type PortalCode } from "@/lib/integrations/portals/types";
import { sourceLabel } from "@/lib/ui-format";

const STEPS = [
  "Select portal",
  "Requirements",
  "Credentials",
  "Capabilities",
  "Verify connection",
  "Webhook / feed",
  "Test enquiry / listing",
  "Activate",
] as const;

type FieldDef = { key: string; label: string; secret: boolean };

export function PortalOnboardingWizard({
  matrices,
  envBlockers,
}: {
  matrices: PortalCapabilityMatrix[];
  envBlockers: string[];
}) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [portal, setPortal] = useState<PortalCode>("99acres");
  const [credentials, setCredentials] = useState<Record<string, string>>({});
  const [webhookUrl, setWebhookUrl] = useState("");
  const [tokenExpires, setTokenExpires] = useState("");
  const [selectedCaps, setSelectedCaps] = useState<string[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [feedPreview, setFeedPreview] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const matrix = useMemo(
    () => matrices.find((m) => m.portal_code === portal) || matrices[0],
    [matrices, portal],
  );

  const fields: FieldDef[] = useMemo(() => {
    const keys = new Set<string>();
    for (const c of matrix.capabilities) {
      if (c.status === "unsupported") continue;
      for (const k of c.required_credentials) keys.add(k);
    }
    const defs: FieldDef[] = [];
    for (const k of keys) {
      defs.push({
        key: k,
        label: k.replaceAll("_", " "),
        secret: /secret|password|token|api_key/i.test(k),
      });
    }
    if (!defs.find((d) => d.key === "account_label")) {
      defs.push({ key: "account_label", label: "account label", secret: false });
    }
    return defs;
  }, [matrix]);

  async function api(action: string, extra: Record<string, unknown> = {}) {
    setError(null);
    setMessage(null);
    const res = await fetch("/api/portal/production", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, portal_code: portal, ...extra }),
    });
    const body = (await res.json()) as Record<string, unknown>;
    if (!res.ok) {
      setError(String(body.error || body.message || "Request failed"));
      return null;
    }
    return body;
  }

  return (
    <div className="space-y-6">
      <ol className="flex flex-wrap gap-2">
        {STEPS.map((label, i) => (
          <li key={label}>
            <button
              type="button"
              onClick={() => setStep(i)}
              className={`rounded-md border px-2.5 py-1 text-xs ${
                i === step
                  ? "border-primary bg-brand-soft text-foreground"
                  : "border-border text-muted-foreground"
              }`}
            >
              {i + 1}. {label}
            </button>
          </li>
        ))}
      </ol>

      {envBlockers.length > 0 ? (
        <Card>
          <CardContent className="space-y-1 p-4 text-sm">
            <p className="font-medium">Production environment blockers</p>
            {envBlockers.map((b) => (
              <p key={b} className="text-muted-foreground">
                · {b}
              </p>
            ))}
            <p className="text-xs text-muted-foreground">
              Demo Mode still works. Live Connected claims stay blocked until these are fixed.
            </p>
          </CardContent>
        </Card>
      ) : null}

      {error ? (
        <p className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      ) : null}
      {message ? (
        <p className="rounded-md border border-border bg-muted/40 px-3 py-2 text-sm">{message}</p>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Step {step + 1}: {STEPS[step]}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {step === 0 ? (
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {PORTAL_CODES.map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => {
                    setPortal(code);
                    setSelectedCaps(
                      matrices
                        .find((m) => m.portal_code === code)
                        ?.capabilities.filter((c) => c.status === "supported")
                        .map((c) => c.key) || [],
                    );
                  }}
                  className={`rounded-lg border p-3 text-left ${
                    portal === code ? "border-primary bg-brand-soft" : "border-border"
                  }`}
                >
                  <p className="font-medium">{sourceLabel(code)}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Adapter · placeholder · not production-ready
                  </p>
                </button>
              ))}
            </div>
          ) : null}

          {step === 1 ? (
            <div className="space-y-3 text-sm">
              <p>
                <span className="font-medium">{matrix.display_name}</span> — adapter class{" "}
                <Badge tone="warning">{matrix.adapter_class}</Badge>{" "}
                <Badge tone="outline">production_ready: false</Badge>
              </p>
              <ul className="space-y-2">
                {matrix.capabilities.map((c) => (
                  <li key={c.key} className="rounded-md border border-border p-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{c.key}</span>
                      <Badge
                        tone={
                          c.status === "supported"
                            ? "success"
                            : c.status === "unsupported"
                              ? "outline"
                              : "warning"
                        }
                      >
                        {c.status}
                      </Badge>
                      <Badge tone="outline">{c.approval_status}</Badge>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">{c.verification_source}</p>
                    {c.required_credentials.length ? (
                      <p className="mt-1 text-xs">
                        Credentials: {c.required_credentials.join(", ")}
                      </p>
                    ) : null}
                    {c.documentation_url ? (
                      <a
                        className="mt-1 inline-block text-xs text-primary underline"
                        href={c.documentation_url}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Partner site
                      </a>
                    ) : (
                      <p className="mt-1 text-xs text-muted-foreground">
                        No official API documentation URL verified in Sambhaal.
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {step === 2 ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {fields.map((f) => (
                <div key={f.key}>
                  <Label htmlFor={f.key}>{f.label}</Label>
                  <Input
                    id={f.key}
                    type={f.secret ? "password" : "text"}
                    autoComplete="off"
                    className="mt-1"
                    value={credentials[f.key] || ""}
                    onChange={(e) =>
                      setCredentials((prev) => ({ ...prev, [f.key]: e.target.value }))
                    }
                  />
                </div>
              ))}
              <div>
                <Label htmlFor="token_expires">Token expiry (optional)</Label>
                <Input
                  id="token_expires"
                  type="datetime-local"
                  className="mt-1"
                  value={tokenExpires}
                  onChange={(e) => setTokenExpires(e.target.value)}
                />
              </div>
              <div className="sm:col-span-2">
                <Button
                  type="button"
                  disabled={pending}
                  onClick={() =>
                    start(async () => {
                      const body = await api("save_credentials", {
                        credentials,
                        rotate: true,
                        token_expires_at: tokenExpires
                          ? new Date(tokenExpires).toISOString()
                          : null,
                        webhook_url: webhookUrl || null,
                      });
                      if (body?.ok) setMessage("Credentials encrypted and saved (server-only).");
                    })
                  }
                >
                  Save credentials
                </Button>
              </div>
              <p className="sm:col-span-2 text-xs text-muted-foreground">
                Secrets are encrypted at rest and never returned to the browser or stored in
                localStorage.
              </p>
            </div>
          ) : null}

          {step === 3 ? (
            <div className="space-y-2">
              {matrix.capabilities.map((c) => (
                <label key={c.key} className="flex items-start gap-2 text-sm">
                  <input
                    type="checkbox"
                    className="mt-1"
                    checked={selectedCaps.includes(c.key)}
                    disabled={c.status === "unsupported"}
                    onChange={(e) => {
                      setSelectedCaps((prev) =>
                        e.target.checked
                          ? [...prev, c.key]
                          : prev.filter((k) => k !== c.key),
                      );
                    }}
                  />
                  <span>
                    <span className="font-medium">{c.key}</span>{" "}
                    <Badge tone="outline">{c.status}</Badge>
                    <span className="block text-xs text-muted-foreground">{c.notes}</span>
                  </span>
                </label>
              ))}
            </div>
          ) : null}

          {step === 4 ? (
            <div className="space-y-3">
              <p className="text-sm text-muted-foreground">
                Connection testing validates credential storage only. It will not mark the portal
                Connected without a verified live partner API call.
              </p>
              <Button
                type="button"
                disabled={pending}
                onClick={() =>
                  start(async () => {
                    const body = await api("test_connection");
                    if (body) setMessage(String(body.message || "Test complete"));
                  })
                }
              >
                Verify connection
              </Button>
            </div>
          ) : null}

          {step === 5 ? (
            <div className="space-y-3">
              <div>
                <Label htmlFor="webhook_url">Webhook URL (partner-facing)</Label>
                <Input
                  id="webhook_url"
                  className="mt-1"
                  placeholder={`/api/webhooks/portals/${portal}`}
                  value={webhookUrl}
                  onChange={(e) => setWebhookUrl(e.target.value)}
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={pending}
                  onClick={() =>
                    start(async () => {
                      const body = await api("generate_feed", { format: "xml" });
                      if (body?.body) {
                        setFeedPreview(String(body.body).slice(0, 1200));
                        setMessage(
                          `XML feed generated (${body.listing_count} listings). Claim: ${body.publication_claim}`,
                        );
                      }
                    })
                  }
                >
                  Preview XML feed
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={pending}
                  onClick={() =>
                    start(async () => {
                      const body = await api("generate_feed", { format: "csv" });
                      if (body?.body) {
                        setFeedPreview(String(body.body).slice(0, 1200));
                        setMessage(
                          `CSV feed generated (${body.listing_count} listings). Claim: ${body.publication_claim}`,
                        );
                      }
                    })
                  }
                >
                  Preview CSV feed
                </Button>
                <Button
                  type="button"
                  disabled={pending}
                  onClick={() =>
                    start(async () => {
                      await api("save_credentials", {
                        credentials,
                        rotate: true,
                        webhook_url: webhookUrl || `/api/webhooks/portals/${portal}`,
                      });
                      setMessage("Webhook / feed settings saved with credentials.");
                    })
                  }
                >
                  Save webhook config
                </Button>
              </div>
              {feedPreview ? (
                <pre className="max-h-64 overflow-auto rounded-md border border-border bg-muted/40 p-3 text-xs">
                  {feedPreview}
                </pre>
              ) : null}
            </div>
          ) : null}

          {step === 6 ? (
            <div className="space-y-3">
              <p className="text-sm text-muted-foreground">
                Runs a DEMO-labelled test enquiry into your CRM. Does not publish to the live
                portal.
              </p>
              <Button
                type="button"
                disabled={pending}
                onClick={() =>
                  start(async () => {
                    const body = await api("test_enquiry");
                    if (body?.ok) setMessage("DEMO test enquiry ingested into CRM.");
                  })
                }
              >
                Run test enquiry
              </Button>
            </div>
          ) : null}

          {step === 7 ? (
            <div className="space-y-3">
              <p className="text-sm">
                Activation sets <strong>Partially Connected</strong> when credentials exist. Sambhaal
                will not mark any portal <strong>Connected</strong> or production-ready without
                verified partner API documentation and a successful authenticated API test.
              </p>
              <Button
                type="button"
                disabled={pending}
                onClick={() =>
                  start(async () => {
                    const body = await api("activate");
                    if (body?.ok) {
                      setMessage(String(body.message));
                      router.refresh();
                    }
                  })
                }
              >
                Activate integration
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => router.push("/portal/integrations")}
              >
                Back to integrations
              </Button>
            </div>
          ) : null}

          <div className="flex justify-between border-t border-border pt-4">
            <Button
              type="button"
              variant="ghost"
              disabled={step === 0}
              onClick={() => setStep((s) => Math.max(0, s - 1))}
            >
              Back
            </Button>
            <Button
              type="button"
              disabled={step >= STEPS.length - 1}
              onClick={() => setStep((s) => Math.min(STEPS.length - 1, s + 1))}
            >
              Next
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
