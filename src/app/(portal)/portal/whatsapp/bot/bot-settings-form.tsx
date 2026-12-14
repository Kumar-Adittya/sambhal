"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

const DAY_LABELS: { value: number; label: string }[] = [
  { value: 1, label: "Mon" },
  { value: 2, label: "Tue" },
  { value: 3, label: "Wed" },
  { value: 4, label: "Thu" },
  { value: 5, label: "Fri" },
  { value: 6, label: "Sat" },
  { value: 0, label: "Sun" },
];

type Props = {
  initialConfig: {
    enabled: boolean;
    preferred_language: string;
    tone: string;
    instruction_prompt: string;
    business_introduction: string;
    escalation_rules: string;
  } | null;
  initialRouting: {
    strategy: string;
    fallback_message: string;
    notify_admin_on_queue: boolean;
    timezone: string;
    working_hours_enabled: boolean;
    working_hours: { start: string; end: string; days: number[] };
    outside_hours_message: string;
  };
  agents: Array<{
    id: string;
    name: string;
    availability: string;
    active_count: number;
  }>;
};

export function WaBotSettingsForm({ initialConfig, initialRouting, agents }: Props) {
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  const [enabled, setEnabled] = useState(initialConfig?.enabled ?? false);
  const [language, setLanguage] = useState(initialConfig?.preferred_language || "en");
  const [tone, setTone] = useState(initialConfig?.tone || "friendly");
  const [prompt, setPrompt] = useState(initialConfig?.instruction_prompt || "");
  const [intro, setIntro] = useState(initialConfig?.business_introduction || "");
  const [escalation, setEscalation] = useState(initialConfig?.escalation_rules || "");
  const [strategy, setStrategy] = useState(initialRouting.strategy || "round_robin");
  const [fallback, setFallback] = useState(initialRouting.fallback_message || "");
  const [notifyAdmin, setNotifyAdmin] = useState(initialRouting.notify_admin_on_queue);
  const [timezone, setTimezone] = useState(initialRouting.timezone || "Asia/Kolkata");
  const [hoursEnabled, setHoursEnabled] = useState(initialRouting.working_hours_enabled);
  const [start, setStart] = useState(initialRouting.working_hours.start || "09:00");
  const [end, setEnd] = useState(initialRouting.working_hours.end || "19:00");
  const [days, setDays] = useState<number[]>(initialRouting.working_hours.days || [1, 2, 3, 4, 5, 6]);
  const [outsideMsg, setOutsideMsg] = useState(initialRouting.outside_hours_message || "");

  function saveBot() {
    setMessage(null);
    startTransition(async () => {
      const res = await fetch("/api/whatsapp/bot", {
        method: "PATCH",
        headers: { "Content-Type": "application/json", "x-requested-with": "sambhal" },
        body: JSON.stringify({
          section: "bot",
          enabled,
          preferred_language: language,
          tone,
          instruction_prompt: prompt,
          business_introduction: intro || null,
          escalation_rules: escalation || null,
        }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setMessage(json.error || "save_failed");
        return;
      }
      setMessage("Bot settings saved.");
    });
  }

  function saveRouting() {
    setMessage(null);
    startTransition(async () => {
      const res = await fetch("/api/whatsapp/bot", {
        method: "PATCH",
        headers: { "Content-Type": "application/json", "x-requested-with": "sambhal" },
        body: JSON.stringify({
          section: "routing",
          strategy,
          fallback_message: fallback || null,
          notify_admin_on_queue: notifyAdmin,
          timezone,
          working_hours_enabled: hoursEnabled,
          working_hours: { start, end, days },
          outside_hours_message: outsideMsg || null,
        }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setMessage(json.error || "routing_save_failed");
        return;
      }
      setMessage("Routing & working hours saved.");
    });
  }

  function toggleDay(day: number) {
    setDays((prev) => (prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort()));
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>Bot configuration</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
            />
            Enable auto-reply bot
          </label>
          <label className="block space-y-1">
            <span>Language</span>
            <input
              className="w-full rounded border border-[var(--border)] bg-transparent px-3 py-2"
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
            />
          </label>
          <label className="block space-y-1">
            <span>Tone</span>
            <input
              className="w-full rounded border border-[var(--border)] bg-transparent px-3 py-2"
              value={tone}
              onChange={(e) => setTone(e.target.value)}
            />
          </label>
          <label className="block space-y-1">
            <span>Business introduction</span>
            <textarea
              className="min-h-20 w-full rounded border border-[var(--border)] bg-transparent px-3 py-2"
              value={intro}
              onChange={(e) => setIntro(e.target.value)}
            />
          </label>
          <label className="block space-y-1">
            <span>Escalation rules</span>
            <textarea
              className="min-h-20 w-full rounded border border-[var(--border)] bg-transparent px-3 py-2"
              value={escalation}
              onChange={(e) => setEscalation(e.target.value)}
            />
          </label>
          <label className="block space-y-1">
            <span>Instruction prompt</span>
            <textarea
              className="min-h-40 w-full rounded border border-[var(--border)] bg-transparent px-3 py-2 font-mono text-xs"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
            />
          </label>
          <Button type="button" disabled={pending} onClick={saveBot}>
            Save bot
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Agent routing</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <label className="block space-y-1">
            <span>Strategy</span>
            <select
              className="w-full rounded border border-[var(--border)] bg-transparent px-3 py-2"
              value={strategy}
              onChange={(e) => setStrategy(e.target.value)}
            >
              <option value="round_robin">Round robin</option>
              <option value="workload">Workload</option>
              <option value="weighted">Weighted</option>
              <option value="manual">Manual</option>
            </select>
          </label>
          <label className="block space-y-1">
            <span>Queue fallback message</span>
            <textarea
              className="min-h-20 w-full rounded border border-[var(--border)] bg-transparent px-3 py-2"
              value={fallback}
              onChange={(e) => setFallback(e.target.value)}
            />
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={notifyAdmin}
              onChange={(e) => setNotifyAdmin(e.target.checked)}
            />
            Notify admin when queue builds
          </label>

          <div className="border-t border-[var(--border)] pt-3 space-y-3">
            <p className="font-medium">Working hours</p>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={hoursEnabled}
                onChange={(e) => setHoursEnabled(e.target.checked)}
              />
              Enforce working hours for bot replies
            </label>
            <label className="block space-y-1">
              <span>Timezone</span>
              <input
                className="w-full rounded border border-[var(--border)] bg-transparent px-3 py-2"
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                placeholder="Asia/Kolkata"
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="block space-y-1">
                <span>Start</span>
                <input
                  type="time"
                  className="w-full rounded border border-[var(--border)] bg-transparent px-3 py-2"
                  value={start}
                  onChange={(e) => setStart(e.target.value)}
                />
              </label>
              <label className="block space-y-1">
                <span>End</span>
                <input
                  type="time"
                  className="w-full rounded border border-[var(--border)] bg-transparent px-3 py-2"
                  value={end}
                  onChange={(e) => setEnd(e.target.value)}
                />
              </label>
            </div>
            <div className="flex flex-wrap gap-2">
              {DAY_LABELS.map((d) => (
                <label key={d.value} className="flex items-center gap-1 text-xs">
                  <input
                    type="checkbox"
                    checked={days.includes(d.value)}
                    onChange={() => toggleDay(d.value)}
                  />
                  {d.label}
                </label>
              ))}
            </div>
            <label className="block space-y-1">
              <span>Non-working hours message</span>
              <textarea
                className="min-h-20 w-full rounded border border-[var(--border)] bg-transparent px-3 py-2"
                value={outsideMsg}
                onChange={(e) => setOutsideMsg(e.target.value)}
                placeholder="Sent automatically when a customer messages outside working hours"
              />
            </label>
          </div>

          <Button type="button" disabled={pending} onClick={saveRouting}>
            Save routing
          </Button>

          <div className="border-t border-[var(--border)] pt-3">
            <p className="mb-2 font-medium">Eligible agents</p>
            <p className="mb-2 text-xs text-[var(--muted-foreground)]">
              Create agent logins in{" "}
              <Link
                href="/portal/settings?section=whatsapp"
                className="underline text-[var(--primary)]"
              >
                Settings → WhatsApp & messaging
              </Link>
              .
            </p>
            {agents.length === 0 ? (
              <p className="text-[var(--muted-foreground)]">No available agents right now.</p>
            ) : (
              <ul className="space-y-1">
                {agents.map((a) => (
                  <li key={a.id} className="flex justify-between gap-2">
                    <span>{a.name}</span>
                    <span className="text-[var(--muted-foreground)]">
                      {a.availability} · {a.active_count} open
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </CardContent>
      </Card>

      {message ? (
        <p className="text-sm text-[var(--muted-foreground)] lg:col-span-2">{message}</p>
      ) : null}
    </div>
  );
}
