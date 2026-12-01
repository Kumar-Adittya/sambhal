"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function AdsConnectForm({
  initial,
}: {
  initial: {
    mode: string;
    facebook_page_id: string;
    facebook_page_name: string;
    meta_ad_account_id: string;
  };
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [mode, setMode] = useState(initial.mode === "live" ? "live" : "demo");
  const [pageId, setPageId] = useState(initial.facebook_page_id);
  const [pageName, setPageName] = useState(initial.facebook_page_name);
  const [adAccount, setAdAccount] = useState(initial.meta_ad_account_id);
  const [token, setToken] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function connect() {
    start(async () => {
      setError(null);
      setMessage(null);
      const res = await fetch("/api/ads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "connect",
          mode,
          facebook_page_id: pageId || null,
          facebook_page_name: pageName || null,
          meta_ad_account_id: adAccount || null,
          access_token: token || null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || (data.feature ? "Plan upgrade required for Ads manager" : "Connect failed"));
        return;
      }
      setToken("");
      setMessage("Meta connection saved. Lead webhooks resolve via Facebook Page ID.");
      router.refresh();
    });
  }

  function ingestDemo() {
    start(async () => {
      setError(null);
      setMessage(null);
      const res = await fetch("/api/ads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "ingest_lead",
          payload: {
            id: `demo_${Date.now()}`,
            form_id: "demo_form",
            field_data: [
              { name: "full_name", values: ["Demo Meta Lead"] },
              { name: "phone_number", values: [`98${String(Date.now()).slice(-8)}`] },
              { name: "email", values: ["demo.meta@example.com"] },
            ],
          },
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        setError(data.error || "Demo ingest failed");
        return;
      }
      setMessage(`Demo Meta lead created in CRM${data.lead_id ? ` (${data.lead_id.slice(0, 8)}…)` : ""}.`);
      router.refresh();
    });
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="ads-mode">Mode</Label>
          <select
            id="ads-mode"
            value={mode}
            onChange={(e) => setMode(e.target.value)}
            className="flex h-10 w-full rounded-md border border-border bg-card px-3 text-sm"
          >
            <option value="demo">Demo</option>
            <option value="live">Live</option>
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="ads-page-id">Facebook Page ID</Label>
          <Input
            id="ads-page-id"
            value={pageId}
            onChange={(e) => setPageId(e.target.value)}
            placeholder="Required for webhook routing"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="ads-page-name">Page name</Label>
          <Input
            id="ads-page-name"
            value={pageName}
            onChange={(e) => setPageName(e.target.value)}
            placeholder="Optional display name"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="ads-account">Meta ad account ID</Label>
          <Input
            id="ads-account"
            value={adAccount}
            onChange={(e) => setAdAccount(e.target.value)}
            placeholder="act_…"
          />
        </div>
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="ads-token">Access token (server-side only)</Label>
          <Input
            id="ads-token"
            type="password"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder="Leave blank to keep existing token"
            autoComplete="off"
          />
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button disabled={pending} onClick={connect}>
          Save connection
        </Button>
        <Button disabled={pending} variant="secondary" onClick={ingestDemo}>
          Ingest demo lead
        </Button>
      </div>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {message ? <p className="text-sm text-muted-foreground">{message}</p> : null}
    </div>
  );
}
