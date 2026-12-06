"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

const STEPS = [
  "Campaign info",
  "Calling mode",
  "Audience",
  "Agents",
  "Script",
  "Schedule",
  "Review",
] as const;

type Mode = "agent_assisted" | "automated" | "ivr";

export function CallCampaignWizard() {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [campaignId, setCampaignId] = useState<string | null>(null);
  const [audienceSummary, setAudienceSummary] = useState<Record<string, number> | null>(null);

  const [form, setForm] = useState({
    name: "",
    description: "",
    objective: "",
    mode: "agent_assisted" as Mode,
    timezone: "Asia/Kolkata",
    starts_at: "",
    ends_at: "",
    hours_start: "09:00",
    hours_end: "19:00",
    daily_call_limit: 500,
    max_concurrent: 5,
    max_attempts: 2,
    retry_interval_minutes: 60,
    assignment_strategy: "manual",
    agent_ids: "",
    script_name: "Default script",
    introduction: "",
    main_message: "Hello {{customer_name}}, this is {{dealer_name}} regarding {{property_name}}.",
    closing_message: "Thank you. Goodbye.",
    provider_id: "mock",
  });

  function patch<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  async function api(body: Record<string, unknown>) {
    const res = await fetch("/api/voice/campaigns", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "request_failed");
    return data;
  }

  async function next() {
    setError(null);
    setBusy(true);
    try {
      if (step === 0) {
        if (!form.name.trim()) throw new Error("Campaign name is required");
      }
      if (step === 1 && !campaignId) {
        const data = await api({
          action: "create",
          name: form.name,
          description: form.description,
          objective: form.objective,
          mode: form.mode,
          timezone: form.timezone,
          starts_at: form.starts_at || null,
          ends_at: form.ends_at || null,
          provider_id: form.provider_id,
          calling_hours: {
            start: form.hours_start,
            end: form.hours_end,
            days: [1, 2, 3, 4, 5, 6],
          },
          daily_call_limit: form.daily_call_limit,
          max_concurrent: form.max_concurrent,
          max_attempts: form.max_attempts,
          retry_interval_minutes: form.retry_interval_minutes,
          assignment_strategy: form.assignment_strategy,
        });
        setCampaignId(data.campaign.id);
      }
      if (step === 2 && campaignId) {
        const data = await api({
          action: "audience",
          id: campaignId,
          source_type: "filtered",
          filters: { match: "and", rules: [] },
        });
        setAudienceSummary(data.summary);
      }
      if (step === 3 && campaignId && form.mode === "agent_assisted") {
        const ids = form.agent_ids
          .split(/[\s,]+/)
          .map((s) => s.trim())
          .filter(Boolean);
        if (ids.length) {
          await api({
            action: "assign_agents",
            id: campaignId,
            user_ids: ids,
            strategy: form.assignment_strategy,
          });
        }
      }
      if (step === 4 && campaignId) {
        await api({
          action: "script",
          campaign_id: campaignId,
          name: form.script_name,
          introduction: form.introduction,
          main_message: form.main_message,
          closing_message: form.closing_message,
          variables: [
            "customer_name",
            "dealer_name",
            "agent_name",
            "property_name",
            "property_location",
            "property_price",
          ],
        });
      }
      if (step === 5 && campaignId) {
        await api({
          action: "update",
          id: campaignId,
          patch: {
            starts_at: form.starts_at || null,
            ends_at: form.ends_at || null,
            daily_call_limit: form.daily_call_limit,
            max_concurrent: form.max_concurrent,
            max_attempts: form.max_attempts,
            retry_interval_minutes: form.retry_interval_minutes,
            calling_hours: {
              start: form.hours_start,
              end: form.hours_end,
              days: [1, 2, 3, 4, 5, 6],
            },
          },
        });
      }
      if (step === 6 && campaignId) {
        await api({ action: "approve", id: campaignId });
        router.push(`/portal/communication/call-campaigns/${campaignId}`);
        router.refresh();
        return;
      }
      setStep((s) => Math.min(s + 1, STEPS.length - 1));
    } catch (err) {
      setError(err instanceof Error ? err.message : "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-display text-xl">Create call campaign</CardTitle>
        <p className="text-sm text-[var(--muted-foreground)]">
          Step {step + 1} of {STEPS.length}: {STEPS[step]}
        </p>
        <div className="mt-3 flex flex-wrap gap-1">
          {STEPS.map((label, i) => (
            <span
              key={label}
              className={`rounded px-2 py-0.5 text-xs ${
                i === step
                  ? "bg-[var(--primary)] text-[var(--primary-foreground)]"
                  : i < step
                    ? "bg-[var(--muted)]"
                    : "border border-[var(--border)]"
              }`}
            >
              {label}
            </span>
          ))}
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {error ? (
          <p className="rounded border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800">
            {error}
          </p>
        ) : null}

        {step === 0 && (
          <div className="grid gap-3">
            <label className="grid gap-1 text-sm">
              Campaign name
              <input
                className="rounded border border-[var(--border)] bg-transparent px-3 py-2"
                value={form.name}
                onChange={(e) => patch("name", e.target.value)}
              />
            </label>
            <label className="grid gap-1 text-sm">
              Description
              <textarea
                className="rounded border border-[var(--border)] bg-transparent px-3 py-2"
                value={form.description}
                onChange={(e) => patch("description", e.target.value)}
              />
            </label>
            <label className="grid gap-1 text-sm">
              Objective
              <input
                className="rounded border border-[var(--border)] bg-transparent px-3 py-2"
                value={form.objective}
                onChange={(e) => patch("objective", e.target.value)}
              />
            </label>
            <label className="grid gap-1 text-sm">
              Time zone
              <input
                className="rounded border border-[var(--border)] bg-transparent px-3 py-2"
                value={form.timezone}
                onChange={(e) => patch("timezone", e.target.value)}
              />
            </label>
          </div>
        )}

        {step === 1 && (
          <div className="grid gap-2">
            {(
              [
                ["agent_assisted", "Agent-assisted calling"],
                ["automated", "Automated voice (requires entitlement + provider)"],
                ["ivr", "IVR campaign (requires IVR builder entitlement)"],
              ] as const
            ).map(([value, label]) => (
              <label
                key={value}
                className="flex cursor-pointer items-center gap-2 rounded border border-[var(--border)] px-3 py-2 text-sm"
              >
                <input
                  type="radio"
                  name="mode"
                  checked={form.mode === value}
                  onChange={() => patch("mode", value)}
                />
                {label}
              </label>
            ))}
            <p className="text-xs text-[var(--muted-foreground)]">
              Live PSTN dials stay blocked until VOICE_LIVE_AUTHORIZED=true. Default provider: mock.
            </p>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-2 text-sm">
            <p>
              Audience uses CRM leads with phone consent. Opted-out, suppressed, invalid, and
              duplicate numbers are excluded.
            </p>
            {audienceSummary ? (
              <ul className="list-disc pl-5">
                <li>Matched: {audienceSummary.matched}</li>
                <li>Eligible: {audienceSummary.eligible}</li>
                <li>Excluded: {audienceSummary.excluded}</li>
                <li>Duplicates: {audienceSummary.duplicates}</li>
                <li>Estimated cost (paise): {audienceSummary.estimated_cost_paise}</li>
              </ul>
            ) : (
              <p className="text-[var(--muted-foreground)]">
                Continue to materialize eligible recipients from CRM filters.
              </p>
            )}
          </div>
        )}

        {step === 3 && (
          <div className="grid gap-3 text-sm">
            {form.mode === "agent_assisted" ? (
              <>
                <label className="grid gap-1">
                  Assignment strategy
                  <select
                    className="rounded border border-[var(--border)] bg-transparent px-3 py-2"
                    value={form.assignment_strategy}
                    onChange={(e) => patch("assignment_strategy", e.target.value)}
                  >
                    <option value="manual">Manual</option>
                    <option value="round_robin">Round-robin</option>
                    <option value="workload">Workload-based</option>
                    <option value="team">Team</option>
                  </select>
                </label>
                <label className="grid gap-1">
                  Agent user IDs (comma-separated). Leave empty for all agents.
                  <input
                    className="rounded border border-[var(--border)] bg-transparent px-3 py-2"
                    value={form.agent_ids}
                    onChange={(e) => patch("agent_ids", e.target.value)}
                  />
                </label>
              </>
            ) : (
              <p>Agent assignment is skipped for automated / IVR modes.</p>
            )}
          </div>
        )}

        {step === 4 && (
          <div className="grid gap-3 text-sm">
            <label className="grid gap-1">
              Script name
              <input
                className="rounded border border-[var(--border)] bg-transparent px-3 py-2"
                value={form.script_name}
                onChange={(e) => patch("script_name", e.target.value)}
              />
            </label>
            <label className="grid gap-1">
              Introduction
              <textarea
                className="rounded border border-[var(--border)] bg-transparent px-3 py-2"
                value={form.introduction}
                onChange={(e) => patch("introduction", e.target.value)}
              />
            </label>
            <label className="grid gap-1">
              Main message
              <textarea
                className="min-h-24 rounded border border-[var(--border)] bg-transparent px-3 py-2"
                value={form.main_message}
                onChange={(e) => patch("main_message", e.target.value)}
              />
            </label>
            <label className="grid gap-1">
              Closing
              <textarea
                className="rounded border border-[var(--border)] bg-transparent px-3 py-2"
                value={form.closing_message}
                onChange={(e) => patch("closing_message", e.target.value)}
              />
            </label>
          </div>
        )}

        {step === 5 && (
          <div className="grid gap-3 sm:grid-cols-2 text-sm">
            <label className="grid gap-1">
              Start
              <input
                type="datetime-local"
                className="rounded border border-[var(--border)] bg-transparent px-3 py-2"
                value={form.starts_at}
                onChange={(e) => patch("starts_at", e.target.value)}
              />
            </label>
            <label className="grid gap-1">
              End
              <input
                type="datetime-local"
                className="rounded border border-[var(--border)] bg-transparent px-3 py-2"
                value={form.ends_at}
                onChange={(e) => patch("ends_at", e.target.value)}
              />
            </label>
            <label className="grid gap-1">
              Hours start
              <input
                className="rounded border border-[var(--border)] bg-transparent px-3 py-2"
                value={form.hours_start}
                onChange={(e) => patch("hours_start", e.target.value)}
              />
            </label>
            <label className="grid gap-1">
              Hours end
              <input
                className="rounded border border-[var(--border)] bg-transparent px-3 py-2"
                value={form.hours_end}
                onChange={(e) => patch("hours_end", e.target.value)}
              />
            </label>
            <label className="grid gap-1">
              Daily limit
              <input
                type="number"
                className="rounded border border-[var(--border)] bg-transparent px-3 py-2"
                value={form.daily_call_limit}
                onChange={(e) => patch("daily_call_limit", Number(e.target.value))}
              />
            </label>
            <label className="grid gap-1">
              Max concurrent
              <input
                type="number"
                className="rounded border border-[var(--border)] bg-transparent px-3 py-2"
                value={form.max_concurrent}
                onChange={(e) => patch("max_concurrent", Number(e.target.value))}
              />
            </label>
            <label className="grid gap-1">
              Max attempts
              <input
                type="number"
                className="rounded border border-[var(--border)] bg-transparent px-3 py-2"
                value={form.max_attempts}
                onChange={(e) => patch("max_attempts", Number(e.target.value))}
              />
            </label>
            <label className="grid gap-1">
              Retry interval (min)
              <input
                type="number"
                className="rounded border border-[var(--border)] bg-transparent px-3 py-2"
                value={form.retry_interval_minutes}
                onChange={(e) => patch("retry_interval_minutes", Number(e.target.value))}
              />
            </label>
          </div>
        )}

        {step === 6 && (
          <div className="space-y-2 text-sm">
            <p>
              Review and approve. Approval is required before READY / SCHEDULED / execution.
            </p>
            <ul className="list-disc pl-5">
              <li>Name: {form.name}</li>
              <li>Mode: {form.mode}</li>
              <li>Provider: {form.provider_id} (mock by default)</li>
              <li>Eligible: {audienceSummary?.eligible ?? "—"}</li>
              <li>Excluded: {audienceSummary?.excluded ?? "—"}</li>
              <li>Est. cost (paise): {audienceSummary?.estimated_cost_paise ?? "—"}</li>
            </ul>
            <p className="text-xs text-[var(--muted-foreground)]">
              Automated campaigns remain subject to consent, TRAI/DND gates, and provider
              authorization. Live dials are blocked without operator approval.
            </p>
          </div>
        )}

        <div className="flex justify-between pt-2">
          <Button
            type="button"
            variant="outline"
            disabled={busy || step === 0}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
          >
            Back
          </Button>
          <Button type="button" disabled={busy} onClick={() => void next()}>
            {busy ? "Working…" : step === 6 ? "Approve campaign" : "Continue"}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
