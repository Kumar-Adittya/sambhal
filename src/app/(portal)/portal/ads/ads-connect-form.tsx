"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type AssetRow = {
  id: string;
  asset_type: string;
  external_id: string;
  name: string | null;
  parent_external_id?: string | null;
  selected: boolean;
  webhook_status: string;
  webhook_error: string | null;
};

type Health = {
  state: string;
  displayLabel: string;
  isDemo: boolean;
  mode: string;
  facebookPage: { id: string; name: string | null } | null;
  instagram: { id: string; name: string | null } | null;
  adAccountId: string | null;
  missingScopes: string[];
  webhookStatus: string;
  reconnectRecommended: boolean;
  notes: string[];
  tokenExpiresAt: string | null;
};

export function AdsConnectForm({
  initial,
  health,
  assets,
  oauthConfigured,
}: {
  initial: {
    mode: string;
    facebook_page_id: string;
    facebook_page_name: string;
    meta_ad_account_id: string;
  };
  health: Health;
  assets: AssetRow[];
  oauthConfigured: boolean;
}) {
  const router = useRouter();
  const search = useSearchParams();
  const [pending, start] = useTransition();
  const [pageId, setPageId] = useState(initial.facebook_page_id);
  const [pageName, setPageName] = useState(initial.facebook_page_name);
  const [adAccount, setAdAccount] = useState(initial.meta_ad_account_id);
  const [selectedPages, setSelectedPages] = useState<string[]>(
    assets.filter((a) => a.asset_type === "page" && a.selected).map((a) => a.external_id),
  );
  const [selectedAds, setSelectedAds] = useState<string[]>(
    assets
      .filter((a) => a.asset_type === "ad_account" && a.selected)
      .map((a) => a.external_id),
  );
  const [selectedIg, setSelectedIg] = useState<string[]>(
    assets
      .filter((a) => a.asset_type === "instagram" && a.selected)
      .map((a) => a.external_id),
  );
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const status = search.get("meta_oauth");
    if (!status) return;
    if (status === "connected") {
      setMessage(
        search.get("status") === "permission_required"
          ? "Meta connected, but some required permissions are missing. Review granted scopes and reconnect if needed."
          : "Meta account connected. Select Pages and Ad Accounts below, then subscribe lead webhooks.",
      );
    } else if (status === "denied") {
      setError(`Meta authorization cancelled: ${search.get("reason") || "denied"}`);
    } else if (status === "failed") {
      setError(`Meta authorization failed: ${search.get("reason") || "unknown"}`);
    }
  }, [search]);

  function connectMeta() {
    start(async () => {
      setError(null);
      setMessage(null);
      const res = await fetch("/api/ads/oauth/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ redirect_path: "/portal/ads" }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(
          data.message ||
            data.error ||
            (data.feature ? "Plan upgrade required for Ads manager" : "Could not start Meta OAuth"),
        );
        return;
      }
      if (data.authorizeUrl) {
        window.location.href = data.authorizeUrl as string;
        return;
      }
      setError("authorize_url_missing");
    });
  }

  function saveDemo() {
    start(async () => {
      setError(null);
      setMessage(null);
      const res = await fetch("/api/ads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "connect",
          mode: "demo",
          facebook_page_id: pageId || null,
          facebook_page_name: pageName || null,
          meta_ad_account_id: adAccount || null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.message || data.error || "Demo save failed");
        return;
      }
      setMessage(
        "Demo Page mapping saved. This is not live Meta authorization — use Connect Meta for production.",
      );
      router.refresh();
    });
  }

  function disconnect() {
    start(async () => {
      setError(null);
      setMessage(null);
      const res = await fetch("/api/ads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "disconnect" }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        setError(data.error || "Disconnect failed");
        return;
      }
      setMessage("Meta disconnected. Tokens removed server-side.");
      router.refresh();
    });
  }

  function refreshAssets() {
    start(async () => {
      setError(null);
      setMessage(null);
      const res = await fetch("/api/ads/assets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "refresh" }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Asset discovery failed");
        return;
      }
      setMessage(
        `Discovered ${Array.isArray(data.assets) ? data.assets.length : 0} assets from Meta.`,
      );
      router.refresh();
    });
  }

  function saveSelection() {
    start(async () => {
      setError(null);
      setMessage(null);
      const res = await fetch("/api/ads/assets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "select",
          page_ids: selectedPages,
          ad_account_ids: selectedAds,
          instagram_ids: selectedIg,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        setError(data.error || "Selection failed");
        return;
      }
      setMessage("Selected assets saved for this dealer account.");
      router.refresh();
    });
  }

  function webhookAction(pageExternalId: string, action: "subscribe" | "unsubscribe") {
    start(async () => {
      setError(null);
      setMessage(null);
      const res = await fetch("/api/ads/webhooks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, page_id: pageExternalId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.ok === false) {
        setError(
          data.error ||
            (data.status === "pending"
              ? "Subscription pending Meta confirmation"
              : "Webhook update failed"),
        );
        if (data.status) router.refresh();
        return;
      }
      setMessage(
        action === "subscribe"
          ? "Leadgen webhook subscription confirmed by Meta."
          : "Page unsubscribed from leadgen webhooks.",
      );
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
      setMessage(
        `Demo Meta lead created in CRM${data.lead_id ? ` (${String(data.lead_id).slice(0, 8)}…)` : ""}.`,
      );
      router.refresh();
    });
  }

  function toggle(list: string[], id: string, set: (v: string[]) => void) {
    set(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  }

  const pages = assets.filter((a) => a.asset_type === "page");
  const adAccounts = assets.filter((a) => a.asset_type === "ad_account");
  const igAccounts = assets.filter((a) => a.asset_type === "instagram");
  const liveConnected = health.mode === "live" && health.state !== "not_connected" && health.state !== "disconnected";

  return (
    <div className="space-y-6">
      <div className="space-y-2 rounded-lg border border-border bg-muted/30 p-4 text-sm">
        <p className="font-medium">Integration health: {health.displayLabel}</p>
        {health.facebookPage ? (
          <p className="text-muted-foreground">
            Page: {health.facebookPage.name || health.facebookPage.id}
          </p>
        ) : null}
        {health.instagram ? (
          <p className="text-muted-foreground">
            Instagram: {health.instagram.name || health.instagram.id}
          </p>
        ) : null}
        {health.adAccountId ? (
          <p className="text-muted-foreground">Ad account: {health.adAccountId}</p>
        ) : null}
        <p className="text-muted-foreground">Webhook: {health.webhookStatus}</p>
        {health.notes.map((n) => (
          <p key={n} className="text-muted-foreground">
            {n}
          </p>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        <Button disabled={pending || !oauthConfigured} onClick={connectMeta}>
          {health.reconnectRecommended ? "Reconnect Meta" : "Connect Meta"}
        </Button>
        {liveConnected ? (
          <Button disabled={pending} variant="secondary" onClick={disconnect}>
            Disconnect
          </Button>
        ) : null}
        {liveConnected ? (
          <Button disabled={pending} variant="secondary" onClick={refreshAssets}>
            Refresh assets
          </Button>
        ) : null}
        <Button disabled={pending} variant="secondary" onClick={ingestDemo}>
          Ingest demo lead
        </Button>
      </div>
      {!oauthConfigured ? (
        <p className="text-sm text-muted-foreground">
          Live OAuth needs META_APP_ID and META_APP_SECRET. Demo lead capture still works below.
        </p>
      ) : null}

      {pages.length || adAccounts.length || igAccounts.length ? (
        <div className="space-y-4">
          <div>
            <h3 className="text-sm font-medium">Facebook Pages</h3>
            <ul className="mt-2 space-y-2">
              {pages.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center gap-3 text-sm">
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={selectedPages.includes(p.external_id)}
                      onChange={() => toggle(selectedPages, p.external_id, setSelectedPages)}
                    />
                    <span>{p.name || p.external_id}</span>
                  </label>
                  <span className="text-muted-foreground">webhook: {p.webhook_status}</span>
                  {selectedPages.includes(p.external_id) ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={pending}
                      onClick={() =>
                        webhookAction(
                          p.external_id,
                          p.webhook_status === "subscribed" ? "unsubscribe" : "subscribe",
                        )
                      }
                    >
                      {p.webhook_status === "subscribed" ? "Unsubscribe" : "Subscribe leadgen"}
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
          {adAccounts.length ? (
            <div>
              <h3 className="text-sm font-medium">Ad accounts</h3>
              <ul className="mt-2 space-y-2">
                {adAccounts.map((a) => (
                  <li key={a.id}>
                    <label className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={selectedAds.includes(a.external_id)}
                        onChange={() => toggle(selectedAds, a.external_id, setSelectedAds)}
                      />
                      <span>{a.name || a.external_id}</span>
                    </label>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {igAccounts.length ? (
            <div>
              <h3 className="text-sm font-medium">Instagram accounts</h3>
              <p className="text-xs text-muted-foreground">
                Professional accounts linked to Pages. Not every Instagram account is eligible for
                every advertising workflow.
              </p>
              <ul className="mt-2 space-y-2">
                {igAccounts.map((a) => (
                  <li key={a.id}>
                    <label className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={selectedIg.includes(a.external_id)}
                        onChange={() => toggle(selectedIg, a.external_id, setSelectedIg)}
                      />
                      <span>
                        {a.name || a.external_id}
                        {a.parent_external_id ? ` (Page ${a.parent_external_id})` : ""}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <Button disabled={pending} onClick={saveSelection}>
            Save asset selection
          </Button>
        </div>
      ) : null}

      <div className="space-y-3 border-t border-border pt-4">
        <p className="text-sm font-medium">Demo Page mapping</p>
        <p className="text-xs text-muted-foreground">
          For local CRM routing tests only. Does not authorize Meta or activate webhook subscriptions.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="ads-page-id">Facebook Page ID</Label>
            <Input
              id="ads-page-id"
              value={pageId}
              onChange={(e) => setPageId(e.target.value)}
              placeholder="Demo routing id"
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
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="ads-account">Meta ad account ID (demo label)</Label>
            <Input
              id="ads-account"
              value={adAccount}
              onChange={(e) => setAdAccount(e.target.value)}
              placeholder="act_…"
            />
          </div>
        </div>
        <Button disabled={pending} variant="secondary" onClick={saveDemo}>
          Save demo mapping
        </Button>
      </div>

      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {message ? <p className="text-sm text-muted-foreground">{message}</p> : null}
    </div>
  );
}
