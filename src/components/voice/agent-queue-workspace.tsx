"use client";

import { useCallback, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

type Recipient = {
  id: string;
  name?: string | null;
  phone_display?: string;
  campaign_name?: string;
  lead_status?: string | null;
  preferred_location?: string | null;
  interested_type?: string | null;
  campaign_id?: string;
};

const DISPOSITIONS = [
  "interested",
  "not_interested",
  "callback",
  "wrong_number",
  "converted",
  "no_answer",
  "busy",
  "voicemail",
  "other",
] as const;

export function AgentQueueWorkspace({ campaignId }: { campaignId?: string }) {
  const [recipient, setRecipient] = useState<Recipient | null>(null);
  const [callId, setCallId] = useState<string | null>(null);
  const [agentNumber, setAgentNumber] = useState("");
  const [notes, setNotes] = useState("");
  const [disposition, setDisposition] = useState<(typeof DISPOSITIONS)[number]>("interested");
  const [followUpAt, setFollowUpAt] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const claim = useCallback(async () => {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/voice/agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "claim", campaign_id: campaignId || null }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "claim_failed");
      setRecipient(data.recipient);
      setCallId(null);
      if (!data.recipient) setMessage("No eligible leads in queue.");
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "error");
    } finally {
      setBusy(false);
    }
  }, [campaignId]);

  async function callLead() {
    if (!recipient) return;
    if (!agentNumber.trim()) {
      setMessage("Enter your agent callback number for click-to-call.");
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/voice/agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "call",
          recipient_id: recipient.id,
          agent_number: agentNumber,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "call_failed");
      setCallId(data.callId);
      setMessage(data.simulated ? "Mock call initiated (simulated)." : "Call initiated.");
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "error");
    } finally {
      setBusy(false);
    }
  }

  async function skip() {
    if (!recipient) return;
    setBusy(true);
    try {
      await fetch("/api/voice/agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "skip",
          recipient_id: recipient.id,
          reason: "skipped_by_agent",
        }),
      });
      setRecipient(null);
      await claim();
    } finally {
      setBusy(false);
    }
  }

  async function saveDisposition() {
    if (!callId) {
      setMessage("Start a call before saving disposition.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/voice/agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "disposition",
          call_id: callId,
          disposition,
          notes,
          follow_up_at: followUpAt || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "failed");
      setMessage("Disposition saved. Loading next lead…");
      setRecipient(null);
      setCallId(null);
      setNotes("");
      await claim();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Lead workspace</CardTitle>
          <Button size="sm" disabled={busy} onClick={() => void claim()}>
            {recipient ? "Refresh claim" : "Next lead"}
          </Button>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          {message ? <p className="text-[var(--muted-foreground)]">{message}</p> : null}
          {!recipient ? (
            <p>Claim the next eligible campaign lead to begin.</p>
          ) : (
            <>
              <p className="text-lg font-medium">{recipient.name || "Unknown lead"}</p>
              <p>Phone: {recipient.phone_display}</p>
              <p>Campaign: {recipient.campaign_name}</p>
              <p>Status: {recipient.lead_status || "—"}</p>
              <p>Interest: {recipient.interested_type || "—"}</p>
              <p>Location: {recipient.preferred_location || "—"}</p>
              <label className="grid gap-1">
                Your number (for provider click-to-call)
                <input
                  className="rounded border border-[var(--border)] bg-transparent px-3 py-2"
                  value={agentNumber}
                  onChange={(e) => setAgentNumber(e.target.value)}
                  placeholder="91XXXXXXXXXX"
                />
              </label>
              <div className="flex flex-wrap gap-2">
                <Button disabled={busy} onClick={() => void callLead()}>
                  Call
                </Button>
                <Button variant="outline" disabled={busy} onClick={() => void skip()}>
                  Skip
                </Button>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Disposition</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <p className="text-[var(--muted-foreground)]">
            Call ID: {callId || "—"} (numbers stay masked; provider mediates the bridge)
          </p>
          <label className="grid gap-1">
            Outcome
            <select
              className="rounded border border-[var(--border)] bg-transparent px-3 py-2"
              value={disposition}
              onChange={(e) => setDisposition(e.target.value as (typeof DISPOSITIONS)[number])}
            >
              {DISPOSITIONS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1">
            Notes
            <textarea
              className="min-h-24 rounded border border-[var(--border)] bg-transparent px-3 py-2"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </label>
          <label className="grid gap-1">
            Follow-up
            <input
              type="datetime-local"
              className="rounded border border-[var(--border)] bg-transparent px-3 py-2"
              value={followUpAt}
              onChange={(e) => setFollowUpAt(e.target.value)}
            />
          </label>
          <Button disabled={busy || !callId} onClick={() => void saveDisposition()}>
            Save & next
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
