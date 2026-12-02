"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type CampaignRow = {
  id: string;
  name: string;
  status: string;
  objective: string | null;
  demo: boolean;
  publish_mode: string;
  daily_budget: number | null;
  currency: string | null;
  external_campaign_id: string | null;
  spend_to_date: number | null;
  leads_count: number | null;
  template_key: string | null;
};

type Template = {
  key: string;
  name: string;
  description: string;
  note: string;
};

export function AdsCampaignPanel({
  campaigns,
  templates,
  instagram,
}: {
  campaigns: CampaignRow[];
  templates: Template[];
  instagram: {
    eligible_for_ads: boolean;
    organic_connected: boolean;
    notes: string[];
  };
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [name, setName] = useState("");
  const [templateKey, setTemplateKey] = useState(templates[0]?.key || "");
  const [dailyBudget, setDailyBudget] = useState("500");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reviewJson, setReviewJson] = useState<string | null>(null);

  function createDemoCampaign() {
    start(async () => {
      setError(null);
      setMessage(null);
      const res = await fetch("/api/ads/campaigns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create",
          name: name || "Demo property campaign",
          template_key: templateKey || null,
          daily_budget: Number(dailyBudget) || 500,
          currency: "INR",
          demo: true,
          objective: "OUTCOME_LEADS",
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        setError(data.error || data.message || "Create failed");
        return;
      }
      const campaignId = data.campaign?.id as string;

      // Scaffold ad set + creative + ad for demo workflow exploration
      const creativeRes = await fetch("/api/ads/creatives", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create",
          name: "Demo creative",
          format: "image",
          primary_text: "Enquire about our latest inventory.",
          headline: "Property enquiry",
          description: "Dealer demo creative — not published to Meta.",
          call_to_action: "SIGN_UP",
          destination_url: "https://example.com/enquiry",
          demo: true,
        }),
      });
      const creativeData = await creativeRes.json().catch(() => ({}));

      const adsetRes = await fetch("/api/ads/campaigns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create_adset",
          campaign_id: campaignId,
          name: "Demo ad set",
          optimization_goal: "LEAD_GENERATION",
          daily_budget: Number(dailyBudget) || 500,
        }),
      });
      const adsetData = await adsetRes.json().catch(() => ({}));

      if (creativeData.ok && adsetData.ok) {
        await fetch("/api/ads/campaigns", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "create_ad",
            campaign_id: campaignId,
            adset_id: adsetData.adset.id,
            creative_id: creativeData.creative.id,
            name: "Demo ad",
          }),
        });
      }

      setMessage(
        "Demo campaign scaffold created locally. It will never publish to Meta or spend budget.",
      );
      setName("");
      router.refresh();
    });
  }

  function review(campaignId: string) {
    start(async () => {
      setError(null);
      const res = await fetch("/api/ads/campaigns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "review", campaign_id: campaignId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        setError(data.error || "Review failed");
        return;
      }
      setReviewJson(JSON.stringify(data.review, null, 2));
    });
  }

  function publishLive(campaignId: string) {
    start(async () => {
      setError(null);
      setMessage(null);
      const key = `pub_${campaignId}_${Date.now()}`;
      const res = await fetch("/api/ads/campaigns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "publish",
          campaign_id: campaignId,
          confirm_publish: true,
          idempotency_key: key,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        setError(data.message || data.error || "Publish failed");
        if (data.recovery) setReviewJson(JSON.stringify(data.recovery, null, 2));
        return;
      }
      setMessage(
        data.note ||
          `Published to Meta as PAUSED (${data.meta_campaign_id}). Resume to deliver.`,
      );
      router.refresh();
    });
  }

  function delivery(campaignId: string, action: "pause" | "resume") {
    start(async () => {
      setError(null);
      const res = await fetch("/api/ads/campaigns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, campaign_id: campaignId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        setError(data.error || `${action} failed`);
        return;
      }
      setMessage(`Campaign ${action}d (${data.status}).`);
      router.refresh();
    });
  }

  function refreshInsights() {
    start(async () => {
      setError(null);
      const res = await fetch("/api/ads/insights", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "refresh", date_preset: "last_7d" }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        setError(data.message || data.error || "Insights refresh failed");
        return;
      }
      setMessage("Insights sync job processed (live Meta data only).");
      router.refresh();
    });
  }

  return (
    <div className="space-y-4 border-t border-border pt-6">
      <div>
        <h2 className="text-lg font-semibold">Campaigns</h2>
        <p className="text-sm text-muted-foreground">
          Create demo drafts freely. Live publish requires Meta OAuth, entitlements, review
          confirmation, and never treats a local draft as published.
        </p>
      </div>

      <div className="rounded-lg border border-border bg-muted/20 p-3 text-sm">
        <p className="font-medium">Instagram advertising</p>
        <p className="text-muted-foreground">
          Organic connected: {instagram.organic_connected ? "yes" : "no"} · Eligible for ads:{" "}
          {instagram.eligible_for_ads ? "yes" : "no"}
        </p>
        {instagram.notes.slice(0, 2).map((n) => (
          <p key={n} className="text-muted-foreground">
            {n}
          </p>
        ))}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="camp-name">Campaign name</Label>
          <Input
            id="camp-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Spring project launch"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="camp-template">Template</Label>
          <select
            id="camp-template"
            value={templateKey}
            onChange={(e) => setTemplateKey(e.target.value)}
            className="flex h-10 w-full rounded-md border border-border bg-card px-3 text-sm"
          >
            {templates.map((t) => (
              <option key={t.key} value={t.key}>
                {t.name}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="camp-budget">Daily budget (INR)</Label>
          <Input
            id="camp-budget"
            value={dailyBudget}
            onChange={(e) => setDailyBudget(e.target.value)}
            inputMode="decimal"
          />
          <p className="text-xs text-muted-foreground">
            Meta bills your Ad Account directly. Sambhaal does not collect this budget.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button disabled={pending} onClick={createDemoCampaign}>
          Create demo campaign
        </Button>
        <Button disabled={pending} variant="secondary" onClick={refreshInsights}>
          Refresh live insights
        </Button>
      </div>

      {campaigns.length ? (
        <ul className="divide-y divide-border rounded-lg border border-border">
          {campaigns.map((c) => (
            <li key={c.id} className="space-y-2 px-4 py-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-medium">{c.name}</p>
                  <p className="text-muted-foreground">
                    {c.status} · {c.objective || "—"} · {c.demo ? "demo" : c.publish_mode}
                    {c.external_campaign_id ? ` · Meta ${c.external_campaign_id}` : ""}
                  </p>
                  <p className="text-muted-foreground">
                    Budget: {c.currency || "INR"} {c.daily_budget ?? "—"}/day · Spend:{" "}
                    {c.spend_to_date == null ? "unavailable" : c.spend_to_date} · Leads:{" "}
                    {c.leads_count ?? 0}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="secondary" disabled={pending} onClick={() => review(c.id)}>
                    Review
                  </Button>
                  {!c.demo ? (
                    <Button
                      size="sm"
                      disabled={pending}
                      onClick={() => publishLive(c.id)}
                    >
                      Publish to Meta
                    </Button>
                  ) : null}
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={pending}
                    onClick={() => delivery(c.id, "pause")}
                  >
                    Pause
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={pending}
                    onClick={() => delivery(c.id, "resume")}
                  >
                    Resume
                  </Button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">No campaigns yet.</p>
      )}

      {reviewJson ? (
        <pre className="max-h-64 overflow-auto rounded-lg border border-border bg-card p-3 text-xs">
          {reviewJson}
        </pre>
      ) : null}
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {message ? <p className="text-sm text-muted-foreground">{message}</p> : null}
    </div>
  );
}
