"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  CAMPAIGN_CHANNELS,
  parseAudienceCsv,
  type AudienceRow,
  type CampaignChannel,
} from "@/lib/campaigns";
import type { TemplateRow } from "./template-studio";

export type LeadContact = {
  id: string;
  name: string;
  mobile: string;
  whatsapp_number: string | null;
  email: string | null;
  consent: boolean;
  status: string;
  score_label: string;
  source: string;
};

export function MessageCampaignForm({
  templates,
  leads,
  businessName,
}: {
  templates: TemplateRow[];
  leads: LeadContact[];
  businessName: string;
}) {
  const router = useRouter();
  const [channel, setChannel] = useState<CampaignChannel>("whatsapp");
  const [name, setName] = useState("");
  const [templateId, setTemplateId] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [audienceMode, setAudienceMode] = useState<"system_leads" | "import">("system_leads");
  const [selectedLeadIds, setSelectedLeadIds] = useState<Set<string>>(new Set());
  const [csvText, setCsvText] = useState("name,phone,email\n");
  const [sendNow, setSendNow] = useState(false);
  const [scheduledAt, setScheduledAt] = useState(() => {
    const d = new Date();
    d.setHours(d.getHours() + 2);
    d.setMinutes(0, 0, 0);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  });
  const [skipNoConsent, setSkipNoConsent] = useState(true);
  const [leadFilter, setLeadFilter] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  const meta = useMemo(() => CAMPAIGN_CHANNELS.find((c) => c.id === channel)!, [channel]);
  const channelTemplates = useMemo(
    () => templates.filter((t) => t.channel === channel),
    [templates, channel],
  );

  const filteredLeads = useMemo(() => {
    const q = leadFilter.trim().toLowerCase();
    return leads.filter((l) => {
      if (meta.needsPhone && !(l.whatsapp_number || l.mobile)) return false;
      if (meta.needsEmail && !l.email) return false;
      if (!q) return true;
      return (
        l.name.toLowerCase().includes(q) ||
        l.mobile.includes(q) ||
        (l.email || "").toLowerCase().includes(q)
      );
    });
  }, [leads, leadFilter, meta]);

  const importedRows = useMemo(() => parseAudienceCsv(csvText), [csvText]);

  function applyTemplate(id: string) {
    setTemplateId(id);
    const t = templates.find((x) => x.id === id);
    if (!t) return;
    setBody(t.body);
    if (t.subject) setSubject(t.subject);
  }

  function onChannelChange(next: CampaignChannel) {
    setChannel(next);
    setTemplateId("");
    setBody("");
    setSubject("");
    setSelectedLeadIds(new Set());
    setError(null);
    setOk(null);
    const first = templates.find((t) => t.channel === next);
    if (first) applyTemplate(first.id);
  }

  function toggleLead(id: string) {
    setSelectedLeadIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function selectAllVisible() {
    setSelectedLeadIds(new Set(filteredLeads.map((l) => l.id)));
  }

  function clearSelection() {
    setSelectedLeadIds(new Set());
  }

  function buildAudience(): AudienceRow[] {
    if (audienceMode === "system_leads") {
      return leads
        .filter((l) => selectedLeadIds.has(l.id))
        .map((l) => ({
          lead_id: l.id,
          name: l.name,
          phone: l.whatsapp_number || l.mobile,
          email: l.email,
        }));
    }
    return importedRows;
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    setError(null);
    setOk(null);

    const audience = buildAudience();
    try {
      const res = await fetch("/api/campaigns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "message",
          name: name.trim(),
          channel,
          template_id: templateId || undefined,
          message_subject: subject.trim(),
          message_body: body.trim(),
          send_now: sendNow,
          scheduled_at: sendNow ? undefined : new Date(scheduledAt).toISOString(),
          audience_source: audienceMode,
          audience,
          skip_no_consent: skipNoConsent,
          source: channel,
          medium: "message",
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(
          typeof data.error === "string"
            ? data.error
            : Array.isArray(data.errors)
              ? data.errors[0]
              : "Could not create campaign",
        );
        return;
      }
      const stats = data.stats as { audience?: number; sent?: number } | undefined;
      setOk(
        sendNow
          ? `Campaign sent to ${stats?.sent ?? stats?.audience ?? audience.length} recipients`
          : `Campaign scheduled for ${audience.length} recipients`,
      );
      setName("");
      setSelectedLeadIds(new Set());
      router.refresh();
    } catch {
      setError("Network error");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      <div className="space-y-1.5">
        <Label>
          Channel <span className="text-destructive">*</span>
        </Label>
        <div className="flex flex-wrap gap-2">
          {CAMPAIGN_CHANNELS.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => onChannelChange(c.id)}
              className={`rounded-md border px-3 py-1.5 text-sm transition ${
                channel === c.id
                  ? "border-[var(--primary)] bg-[var(--primary)] text-white"
                  : "border-[var(--border)] bg-card hover:bg-[var(--muted)]"
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="msg_name">
          Campaign name <span className="text-destructive">*</span>
        </Label>
        <Input
          id="msg_name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={`${meta.label} — March inventory blast`}
          required
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="msg_template">
          Template <span className="text-destructive">*</span>
        </Label>
        <select
          id="msg_template"
          value={templateId}
          onChange={(e) => {
            if (e.target.value) applyTemplate(e.target.value);
            else {
              setTemplateId("");
            }
          }}
          className="flex h-10 w-full rounded-md border border-[var(--border)] bg-card px-3 text-sm"
          required={!body.trim()}
        >
          <option value="">Select a saved template or write below</option>
          {channelTemplates.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
        {channelTemplates.length === 0 && (
          <p className="text-xs text-warning">
            No {meta.label} templates yet — create one in Templates, or paste a message body below.
          </p>
        )}
      </div>

      {meta.needsSubject && (
        <div className="space-y-1.5">
          <Label htmlFor="msg_subject">
            Email subject <span className="text-destructive">*</span>
          </Label>
          <Input
            id="msg_subject"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            required
          />
        </div>
      )}

      <div className="space-y-1.5">
        <Label htmlFor="msg_body">
          Message body <span className="text-destructive">*</span>
        </Label>
        <textarea
          id="msg_body"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          required
          rows={5}
          className="w-full rounded-md border border-[var(--border)] bg-card px-3 py-2 text-sm"
          placeholder={`Hi {{name}}, ${businessName} has…`}
        />
        <p className="text-xs text-[var(--muted-foreground)]">Placeholders: {meta.placeholders}</p>
      </div>

      <div className="space-y-3 rounded-md border border-[var(--border)] p-3">
        <Label>
          Audience <span className="text-destructive">*</span>
        </Label>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setAudienceMode("system_leads")}
            className={`rounded-md border px-3 py-1.5 text-sm ${
              audienceMode === "system_leads"
                ? "border-[var(--primary)] bg-[var(--primary)] text-white"
                : "border-[var(--border)] bg-card"
            }`}
          >
            System customer base
          </button>
          <button
            type="button"
            onClick={() => setAudienceMode("import")}
            className={`rounded-md border px-3 py-1.5 text-sm ${
              audienceMode === "import"
                ? "border-[var(--primary)] bg-[var(--primary)] text-white"
                : "border-[var(--border)] bg-card"
            }`}
          >
            Import CSV
          </button>
        </div>

        {audienceMode === "system_leads" ? (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <Input
                value={leadFilter}
                onChange={(e) => setLeadFilter(e.target.value)}
                placeholder="Filter by name, phone, email"
                className="max-w-xs"
              />
              <Button type="button" variant="outline" size="sm" onClick={selectAllVisible}>
                Select all ({filteredLeads.length})
              </Button>
              <Button type="button" variant="ghost" size="sm" onClick={clearSelection}>
                Clear
              </Button>
              <Badge>{selectedLeadIds.size} selected</Badge>
            </div>
            <div className="max-h-56 overflow-auto rounded-md border border-[var(--border)]">
              {filteredLeads.length === 0 ? (
                <p className="p-3 text-sm text-[var(--muted-foreground)]">
                  No customers with {meta.needsEmail ? "email" : "phone"} for {meta.label}.
                </p>
              ) : (
                <ul className="divide-y divide-[var(--border)]">
                  {filteredLeads.map((l) => (
                    <li key={l.id}>
                      <label className="flex cursor-pointer items-start gap-3 px-3 py-2 hover:bg-[var(--muted)]">
                        <input
                          type="checkbox"
                          className="mt-1"
                          checked={selectedLeadIds.has(l.id)}
                          onChange={() => toggleLead(l.id)}
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-medium">{l.name}</span>
                          <span className="block text-xs text-[var(--muted-foreground)]">
                            {l.whatsapp_number || l.mobile}
                            {l.email ? ` · ${l.email}` : ""}
                            {!l.consent ? " · no consent" : ""}
                          </span>
                        </span>
                        <Badge>{l.status.replaceAll("_", " ")}</Badge>
                      </label>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <label className="flex items-center gap-2 text-sm text-[var(--muted-foreground)]">
              <input
                type="checkbox"
                checked={skipNoConsent}
                onChange={(e) => setSkipNoConsent(e.target.checked)}
              />
              Skip contacts without marketing consent
            </label>
          </div>
        ) : (
          <div className="space-y-2">
            <p className="text-xs text-[var(--muted-foreground)]">
              CSV columns: name, phone, email (header optional).{" "}
              {meta.needsPhone ? "Phone is required for this channel." : null}
              {meta.needsEmail ? " Email is required for this channel." : null}
            </p>
            <textarea
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              rows={6}
              className="w-full rounded-md border border-[var(--border)] bg-card px-3 py-2 font-mono text-xs"
              required
            />
            <p className="text-sm text-[var(--muted-foreground)]">
              Parsed recipients: <strong>{importedRows.length}</strong>
            </p>
          </div>
        )}
      </div>

      <div className="space-y-3 rounded-md border border-[var(--border)] p-3">
        <Label>
          Schedule <span className="text-destructive">*</span>
        </Label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={sendNow}
            onChange={(e) => setSendNow(e.target.checked)}
          />
          Send now (queues and marks as sent in demo)
        </label>
        {!sendNow && (
          <div className="space-y-1.5">
            <Label htmlFor="scheduled_at">Send at</Label>
            <Input
              id="scheduled_at"
              type="datetime-local"
              value={scheduledAt}
              onChange={(e) => setScheduledAt(e.target.value)}
              required={!sendNow}
            />
          </div>
        )}
      </div>

      {error && <p className="text-sm text-destructive">{error}</p>}
      {ok && <p className="text-sm text-success">{ok}</p>}

      <Button type="submit" disabled={pending}>
        {pending ? "Creating…" : sendNow ? "Create & send" : "Schedule campaign"}
      </Button>
    </form>
  );
}
