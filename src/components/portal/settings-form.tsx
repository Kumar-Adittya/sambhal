"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function SettingsForm({
  profile,
  wa,
  tokenHint,
  prefs,
  rules,
}: {
  profile: Record<string, unknown> | null;
  wa: Record<string, unknown> | null;
  tokenHint: string | null;
  prefs: Record<string, unknown> | null;
  rules: { id: string; label: string; points: number; enabled: boolean }[];
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [businessName, setBusinessName] = useState(String(profile?.business_name || ""));
  const [welcome, setWelcome] = useState(String(wa?.welcome_message || ""));
  const [token, setToken] = useState("");

  function save() {
    start(async () => {
      await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          profile: { business_name: businessName },
          wa: {
            welcome_message: welcome,
            access_token: token || undefined,
          },
          notifications: prefs,
        }),
      });
      setToken("");
      router.refresh();
    });
  }

  return (
    <div className="space-y-4">
      <label className="block space-y-1 text-sm">
        <Label>Business name</Label>
        <Input value={businessName} onChange={(e) => setBusinessName(e.target.value)} />
      </label>
      <label className="block space-y-1 text-sm">
        <Label>WhatsApp welcome message</Label>
        <textarea
          className="min-h-20 w-full rounded-md border border-[var(--border)] px-3 py-2"
          value={welcome}
          onChange={(e) => setWelcome(e.target.value)}
        />
      </label>
      <div className="rounded-lg bg-[var(--muted)] p-3 text-sm">
        <p>
          Connection: <strong>{String(wa?.connection_status || "disconnected")}</strong>
        </p>
        <p>Number: {String(wa?.display_number || "—")}</p>
        <p>Token on file: {tokenHint || "none"}</p>
      </div>
      <label className="block space-y-1 text-sm">
        <Label>Replace WhatsApp access token (stored server-side only)</Label>
        <Input
          type="password"
          value={token}
          onChange={(e) => setToken(e.target.value)}
          placeholder="Paste token — never shown again"
          autoComplete="off"
        />
      </label>
      <div>
        <p className="mb-2 text-sm font-medium">Lead scoring rules</p>
        <ul className="space-y-1 text-sm">
          {rules.map((r) => (
            <li
              key={r.id}
              className="flex justify-between rounded-md border border-[var(--border)] px-3 py-2"
            >
              <span>{r.label}</span>
              <span>
                {r.points} pts · {r.enabled ? "on" : "off"}
              </span>
            </li>
          ))}
        </ul>
      </div>
      <Button disabled={pending} onClick={save}>
        {pending ? "Saving…" : "Save settings"}
      </Button>
    </div>
  );
}
