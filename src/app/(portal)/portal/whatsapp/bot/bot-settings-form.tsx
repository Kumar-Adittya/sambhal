"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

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

  function saveBot() {
    setMessage(null);
    startTransition(async () => {
      const res = await fetch("/api/whatsapp/bot", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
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
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          section: "routing",
          strategy,
          fallback_message: fallback || null,
          notify_admin_on_queue: notifyAdmin,
        }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setMessage(json.error || "routing_save_failed");
        return;
      }
      setMessage("Routing settings saved.");
    });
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
          <Button type="button" disabled={pending} onClick={saveRouting}>
            Save routing
          </Button>

          <div className="border-t border-[var(--border)] pt-3">
            <p className="mb-2 font-medium">Eligible agents</p>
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
