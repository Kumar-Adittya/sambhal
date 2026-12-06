"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

type SettingsPayload = {
  mode: string;
  live_authorized: boolean;
  providers: { id: string; features: Record<string, boolean> }[];
  credentials: { provider_id: string; status: string }[];
  ivr_flows: { id: string; name: string; status: string }[];
};

const DEFAULT_IVR = {
  nodes: [
    { id: "start", type: "start", label: "Start" },
    {
      id: "greet",
      type: "tts",
      label: "Greeting",
      data: { text: "Press 1 for details, 2 for callback, 3 for agent." },
    },
    { id: "dtmf", type: "collect_dtmf", label: "Collect", data: { maxDigits: 1 } },
    { id: "branch", type: "branch", label: "Route" },
    { id: "transfer", type: "transfer", label: "Agent" },
    { id: "end", type: "end", label: "End" },
  ],
  edges: [
    { id: "e1", from: "start", to: "greet" },
    { id: "e2", from: "greet", to: "dtmf" },
    { id: "e3", from: "dtmf", to: "branch" },
    { id: "e4", from: "branch", to: "transfer", condition: "3" },
    { id: "e5", from: "branch", to: "end" },
    { id: "e6", from: "transfer", to: "end" },
  ],
};

export function VoiceSettingsPanel() {
  const [data, setData] = useState<SettingsPayload | null>(null);
  const [providerId, setProviderId] = useState("exotel");
  const [apiKey, setApiKey] = useState("");
  const [apiToken, setApiToken] = useState("");
  const [sid, setSid] = useState("");
  const [callerId, setCallerId] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [ivrName, setIvrName] = useState("Property interest IVR");

  async function load() {
    const res = await fetch("/api/voice/settings");
    const json = await res.json();
    if (res.ok) setData(json);
    else setMessage(json.error || "failed");
  }

  useEffect(() => {
    void load();
  }, []);

  async function saveCredentials() {
    setMessage(null);
    const res = await fetch("/api/voice/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "save_credentials",
        provider_id: providerId,
        public_config: { callerId },
        secrets: { apiKey, apiToken, sid, webhookSecret: "" },
      }),
    });
    const json = await res.json();
    if (!res.ok) setMessage(json.error || "save_failed");
    else {
      setMessage("Credentials saved (encrypted at rest). Secrets are never returned to the UI.");
      setApiKey("");
      setApiToken("");
      await load();
    }
  }

  async function saveIvr() {
    setMessage(null);
    const res = await fetch("/api/voice/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "save_ivr",
        name: ivrName,
        definition: DEFAULT_IVR,
        provider_id: providerId === "exotel" ? "exotel" : "mock",
      }),
    });
    const json = await res.json();
    if (!res.ok) setMessage(json.error || "ivr_failed");
    else {
      setMessage(`IVR saved (${json.flow?.status}). Nodes disabled when provider lacks capability.`);
      await load();
    }
  }

  return (
    <div className="space-y-4">
      {message ? <p className="text-sm text-[var(--muted-foreground)]">{message}</p> : null}
      <Card>
        <CardHeader>
          <CardTitle>Runtime</CardTitle>
        </CardHeader>
        <CardContent className="space-y-1 text-sm">
          <p>VOICE_PROVIDER_MODE: {data?.mode ?? "…"}</p>
          <p>VOICE_LIVE_AUTHORIZED: {String(data?.live_authorized ?? false)}</p>
          <p className="text-[var(--muted-foreground)]">
            Live dials stay blocked until both mode=live and operator authorization.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Provider credentials</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 text-sm sm:grid-cols-2">
          <label className="grid gap-1">
            Provider
            <select
              className="rounded border border-[var(--border)] bg-transparent px-3 py-2"
              value={providerId}
              onChange={(e) => setProviderId(e.target.value)}
            >
              {(data?.providers || [{ id: "mock" }, { id: "exotel" }]).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.id}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1">
            Caller ID
            <input
              className="rounded border border-[var(--border)] bg-transparent px-3 py-2"
              value={callerId}
              onChange={(e) => setCallerId(e.target.value)}
            />
          </label>
          <label className="grid gap-1">
            API key
            <input
              className="rounded border border-[var(--border)] bg-transparent px-3 py-2"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              type="password"
              autoComplete="off"
            />
          </label>
          <label className="grid gap-1">
            API token
            <input
              className="rounded border border-[var(--border)] bg-transparent px-3 py-2"
              value={apiToken}
              onChange={(e) => setApiToken(e.target.value)}
              type="password"
              autoComplete="off"
            />
          </label>
          <label className="grid gap-1 sm:col-span-2">
            SID / account
            <input
              className="rounded border border-[var(--border)] bg-transparent px-3 py-2"
              value={sid}
              onChange={(e) => setSid(e.target.value)}
            />
          </label>
          <div className="sm:col-span-2">
            <Button onClick={() => void saveCredentials()}>Save encrypted credentials</Button>
          </div>
          <div className="sm:col-span-2 text-xs text-[var(--muted-foreground)]">
            Configured:{" "}
            {(data?.credentials || []).map((c) => `${c.provider_id}:${c.status}`).join(", ") ||
              "none"}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>IVR builder</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <p>
            Simple starter flow: Start → TTS greeting → DTMF → Branch → Transfer/End. Validation
            uses provider capability matrix.
          </p>
          <label className="grid gap-1">
            Flow name
            <input
              className="rounded border border-[var(--border)] bg-transparent px-3 py-2"
              value={ivrName}
              onChange={(e) => setIvrName(e.target.value)}
            />
          </label>
          <Button variant="outline" onClick={() => void saveIvr()}>
            Save / validate sample IVR
          </Button>
          <ul className="list-disc pl-5">
            {(data?.ivr_flows || []).map((f) => (
              <li key={f.id}>
                {f.name} — {f.status}
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Provider capabilities</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          {(data?.providers || []).map((p) => (
            <div key={p.id} className="rounded border border-[var(--border)] p-2">
              <p className="font-medium">{p.id}</p>
              <p className="text-[var(--muted-foreground)]">
                {Object.entries(p.features || {})
                  .map(([k, v]) => `${k}:${v ? "yes" : "no"}`)
                  .join(" · ")}
              </p>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
