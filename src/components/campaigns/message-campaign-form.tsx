"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  AUDIENCE_CSV_TEMPLATE,
  CAMPAIGN_CHANNELS,
  parseAudienceCsv,
  validateAudienceForChannel,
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

export type SegmentOption = {
  id: string;
  name: string;
  created_at: string;
};

type SegmentPreview = {
  matched: number;
  eligible: number;
  excluded: number;
  contacts: { id: string; name: string }[];
};

export type MetaTemplateOption = {
  name: string;
  language: string;
  category: string | null;
  status: string;
  body_preview: string | null;
};

export type CampaignFormInitial = {
  id: string;
  channel: CampaignChannel;
  name: string;
  template_id?: string | null;
  meta_template_name?: string | null;
  meta_template_language?: string | null;
  message_subject?: string | null;
  message_body?: string | null;
  skip_no_consent?: boolean;
  scheduled_at?: string | null;
  lead_ids?: string[];
};

function toDatetimeLocal(iso: string | null | undefined) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function MessageCampaignForm({
  templates,
  metaTemplates = [],
  leads,
  segments = [],
  businessName,
  lockedChannel,
  initial,
  onSuccess,
}: {
  templates: TemplateRow[];
  metaTemplates?: MetaTemplateOption[];
  leads: LeadContact[];
  segments?: SegmentOption[];
  businessName: string;
  lockedChannel?: CampaignChannel;
  initial?: CampaignFormInitial;
  onSuccess?: () => void;
}) {
  const router = useRouter();
  const editing = Boolean(initial?.id);
  const [channel, setChannel] = useState<CampaignChannel>(
    initial?.channel || lockedChannel || "whatsapp",
  );
  const [name, setName] = useState(initial?.name || "");
  const [templateId, setTemplateId] = useState(initial?.template_id || "");
  const [metaTemplateKey, setMetaTemplateKey] = useState(
    initial?.meta_template_name
      ? `${initial.meta_template_name}::${initial.meta_template_language || "en_US"}`
      : "",
  );
  const [subject, setSubject] = useState(initial?.message_subject || "");
  const [body, setBody] = useState(initial?.message_body || "");
  const [audienceMode, setAudienceMode] = useState<"system_leads" | "segment" | "import">(
    "system_leads",
  );
  const [selectedLeadIds, setSelectedLeadIds] = useState<Set<string>>(
    () => new Set(initial?.lead_ids || []),
  );
  const [segmentId, setSegmentId] = useState("");
  const [segmentPreview, setSegmentPreview] = useState<SegmentPreview | null>(null);
  const [segmentLoading, setSegmentLoading] = useState(false);
  const [csvText, setCsvText] = useState("name,phone,email\n");
  const [sendNow, setSendNow] = useState(false);
  const [scheduledAt, setScheduledAt] = useState(() => {
    if (initial?.scheduled_at) {
      const local = toDatetimeLocal(initial.scheduled_at);
      if (local) return local;
    }
    const d = new Date();
    d.setHours(d.getHours() + 2);
    d.setMinutes(0, 0, 0);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  });
  const [skipNoConsent, setSkipNoConsent] = useState(initial?.skip_no_consent !== false);
  const [leadFilter, setLeadFilter] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [confirmLaunch, setConfirmLaunch] = useState(false);
  const [quietStart, setQuietStart] = useState("");
  const [quietEnd, setQuietEnd] = useState("");
  const [estimateText, setEstimateText] = useState<string | null>(null);

  const meta = useMemo(() => CAMPAIGN_CHANNELS.find((c) => c.id === channel)!, [channel]);
  const channelTemplates = useMemo(
    () => templates.filter((t) => t.channel === channel),
    [templates, channel],
  );
  const approvedMetaTemplates = useMemo(
    () =>
      metaTemplates.filter((t) => String(t.status || "").toLowerCase() === "approved"),
    [metaTemplates],
  );
  const selectedMeta = useMemo(() => {
    if (!metaTemplateKey) return null;
    return (
      approvedMetaTemplates.find((t) => `${t.name}::${t.language}` === metaTemplateKey) ||
      approvedMetaTemplates.find((t) => t.name === metaTemplateKey.split("::")[0]) ||
      null
    );
  }, [approvedMetaTemplates, metaTemplateKey]);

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
  const importValidation = useMemo(
    () => validateAudienceForChannel(channel, importedRows),
    [channel, importedRows],
  );

  function downloadAudienceSample() {
    const blob = new Blob([`${AUDIENCE_CSV_TEMPLATE}\n`], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "sambhal-audience-template.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  function applyTemplate(id: string) {
    setTemplateId(id);
    const t = templates.find((x) => x.id === id);
    if (!t) return;
    setBody(t.body);
    if (t.subject) setSubject(t.subject);
  }

  function applyMetaTemplate(key: string) {
    setMetaTemplateKey(key);
    const t = approvedMetaTemplates.find((x) => `${x.name}::${x.language}` === key);
    if (!t) return;
    setBody(t.body_preview || t.name);
    setTemplateId("");
  }

  function onChannelChange(next: CampaignChannel) {
    setChannel(next);
    setTemplateId("");
    setMetaTemplateKey("");
    setBody("");
    setSubject("");
    setSelectedLeadIds(new Set());
    setSegmentPreview(null);
    setError(null);
    setOk(null);
    if (next === "whatsapp" && approvedMetaTemplates[0]) {
      applyMetaTemplate(
        `${approvedMetaTemplates[0].name}::${approvedMetaTemplates[0].language}`,
      );
      return;
    }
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

  const audienceCount =
    audienceMode === "system_leads"
      ? selectedLeadIds.size
      : audienceMode === "segment"
        ? segmentPreview?.eligible ?? 0
        : importValidation.ok.length;

  useEffect(() => {
    if (channel !== "whatsapp" || metaTemplateKey || approvedMetaTemplates.length === 0) return;
    applyMetaTemplate(
      `${approvedMetaTemplates[0].name}::${approvedMetaTemplates[0].language}`,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps -- initial WhatsApp Meta template only
  }, [channel, approvedMetaTemplates, metaTemplateKey]);

  useEffect(() => {
    if (audienceMode !== "segment" || !segmentId) {
      setSegmentPreview(null);
      setSegmentLoading(false);
      return;
    }
    let cancelled = false;
    setSegmentLoading(true);
    void fetch("/api/communications/audience", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ channel, segment_id: segmentId }),
    })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (cancelled) return;
        if (!res.ok) {
          setSegmentPreview(null);
          setError(typeof data.error === "string" ? data.error : "Could not load segment");
          return;
        }
        setError(null);
        setSegmentPreview({
          matched: Number(data.matched || 0),
          eligible: Number(data.eligible || 0),
          excluded: Number(data.excluded || 0),
          contacts: Array.isArray(data.contacts)
            ? (data.contacts as { id: string; name: string }[]).slice(0, 5)
            : Array.isArray(data.sample)
              ? (data.sample as { id: string; name: string }[])
              : [],
        });
      })
      .catch(() => {
        if (!cancelled) {
          setSegmentPreview(null);
          setError("Could not load segment");
        }
      })
      .finally(() => {
        if (!cancelled) setSegmentLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [audienceMode, segmentId, channel]);

  useEffect(() => {
    if (!body.trim() || audienceCount < 1) {
      setEstimateText(null);
      return;
    }
    const timer = window.setTimeout(() => {
      void fetch("/api/communications/estimate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channel, body, recipients: audienceCount }),
      })
        .then((res) => res.json())
        .then((data) => {
          if (!data || data.error) {
            setEstimateText(data?.error ? String(data.error) : null);
            return;
          }
          const rupees = (Number(data.totalPaise || 0) / 100).toLocaleString("en-IN", {
            style: "currency",
            currency: "INR",
          });
          const balance = (Number(data.balancePaise || 0) / 100).toLocaleString("en-IN", {
            style: "currency",
            currency: "INR",
          });
          setEstimateText(
            `${rupees} estimated (${data.segmentsPerMessage || 1} unit(s) each). Wallet ${balance}. ${
              data.sufficient ? "Balance covers this estimate." : "Wallet does not cover this estimate."
            } Acceptance is not delivery.`,
          );
        })
        .catch(() => setEstimateText(null));
    }, 400);
    return () => window.clearTimeout(timer);
  }, [audienceCount, body, channel]);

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
    if (audienceMode === "segment") return [];
    return importValidation.ok;
  }

  async function submitCampaign(saveAsDraft: boolean) {
    setPending(true);
    setError(null);
    setOk(null);

    if (!saveAsDraft && audienceMode === "segment") {
      if (!segmentId) {
        setError("Select a saved segment");
        setPending(false);
        return;
      }
      if (!segmentPreview || segmentPreview.eligible < 1) {
        setError("No eligible contacts in this segment for the selected channel");
        setPending(false);
        return;
      }
    }

    const audience = buildAudience();
    if (!saveAsDraft && audienceMode === "import" && audience.length === 0) {
      setError(
        importValidation.errors[0] ||
          "No valid recipients for this channel. Fix the CSV or download the sample template.",
      );
      setPending(false);
      return;
    }
    if (!saveAsDraft && !confirmLaunch) {
      setError("Confirm the audience, consent check, and wallet estimate before launching.");
      setPending(false);
      return;
    }
    if (!saveAsDraft && channel === "whatsapp" && !selectedMeta) {
      setError("Select an approved Meta WhatsApp template before launching.");
      setPending(false);
      return;
    }
    try {
      const payload = {
        kind: "message",
        name: name.trim(),
        channel,
        template_id: templateId || undefined,
        meta_template_name: selectedMeta?.name,
        meta_template_language: selectedMeta?.language,
        message_subject: subject.trim(),
        message_body: body.trim(),
        send_now: saveAsDraft ? false : sendNow,
        scheduled_at: saveAsDraft || sendNow ? undefined : new Date(scheduledAt).toISOString(),
        audience_source: audienceMode,
        audience: audienceMode === "segment" ? undefined : audience,
        segment_id: audienceMode === "segment" ? segmentId : undefined,
        skip_no_consent: skipNoConsent,
        confirm_launch: !saveAsDraft,
        quiet_start: quietStart || undefined,
        quiet_end: quietEnd || undefined,
        timezone: "Asia/Kolkata",
        source: channel,
        medium: "message",
      };
      const res = editing
        ? await fetch("/api/campaigns", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              id: initial!.id,
              action: "update",
              save_as_draft: saveAsDraft,
              ...payload,
              lead_ids: audienceMode === "system_leads" ? Array.from(selectedLeadIds) : undefined,
            }),
          })
        : await fetch("/api/campaigns", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(
          typeof data.error === "string"
            ? data.error
            : Array.isArray(data.errors)
              ? data.errors[0]
              : editing
                ? "Could not update campaign"
                : "Could not create campaign",
        );
        return;
      }
      const stats = data.stats as {
        audience?: number;
        accepted?: number;
        sent?: number;
        demo?: number;
        blocked?: boolean | number;
        skipped?: number;
      };
      const accepted =
        Number(stats?.accepted ?? 0) ||
        Number(stats?.sent ?? 0) + Number(stats?.demo ?? 0);
      const recipientCount =
        Number(stats?.audience ?? 0) ||
        (audienceMode === "segment" ? segmentPreview?.eligible ?? 0 : audience.length);
      setOk(
        saveAsDraft
          ? "Draft saved. Schedule it when you are ready."
          : sendNow
            ? stats?.blocked
              ? `Campaign queued. Wallet does not cover the next recipient, so nothing further was accepted.`
              : `Provider accepted ${accepted} of ${recipientCount}. Skipped ${stats?.skipped ?? 0}. Acceptance is not delivery.`
            : `Campaign scheduled for ${recipientCount} recipients`,
      );
      if (!editing) {
        setName("");
        setSelectedLeadIds(new Set());
      }
      router.refresh();
      onSuccess?.();
    } catch {
      setError("Network error");
    } finally {
      setPending(false);
    }
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    await submitCampaign(false);
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      {lockedChannel ? (
        <p className="text-sm text-[var(--muted-foreground)]">
          Channel: <span className="font-medium text-foreground">{meta.label}</span>
        </p>
      ) : (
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
      )}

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

      {channel === "whatsapp" ? (
        <div className="space-y-1.5">
          <Label htmlFor="msg_meta_template">
            Meta template <span className="text-destructive">*</span>
          </Label>
          <select
            id="msg_meta_template"
            value={metaTemplateKey}
            onChange={(e) => {
              if (e.target.value) applyMetaTemplate(e.target.value);
              else setMetaTemplateKey("");
            }}
            className="flex h-10 w-full rounded-md border border-[var(--border)] bg-card px-3 text-sm"
            required
          >
            <option value="">Select an approved Meta template</option>
            {approvedMetaTemplates.map((t) => (
              <option key={`${t.name}::${t.language}`} value={`${t.name}::${t.language}`}>
                {t.name} · {t.language}
                {t.category ? ` · ${t.category}` : ""}
              </option>
            ))}
          </select>
          {approvedMetaTemplates.length === 0 ? (
            <p className="text-xs text-warning">
              No sendable Meta templates — sync under WhatsApp → WA templates and use a text-only
              template (e.g. hello_world). Image/carousel templates are not supported in campaigns
              yet.
            </p>
          ) : (
            <p className="text-xs text-[var(--muted-foreground)]">
              Only text / variable Meta templates are listed. Image, video, and carousel templates
              cannot be blasted from campaigns yet. Body below is a preview for estimates only.
            </p>
          )}
        </div>
      ) : (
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
      )}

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
        {estimateText && <p className="text-xs text-[var(--muted-foreground)]">{estimateText}</p>}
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
            onClick={() => setAudienceMode("segment")}
            className={`rounded-md border px-3 py-1.5 text-sm ${
              audienceMode === "segment"
                ? "border-[var(--primary)] bg-[var(--primary)] text-white"
                : "border-[var(--border)] bg-card"
            }`}
          >
            Saved segment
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
        ) : audienceMode === "segment" ? (
          <div className="space-y-2">
            <div className="space-y-1.5">
              <Label htmlFor="segment_id">Segment</Label>
              <select
                id="segment_id"
                value={segmentId}
                onChange={(e) => setSegmentId(e.target.value)}
                className="flex h-10 w-full rounded-md border border-[var(--border)] bg-card px-3 text-sm"
                required
              >
                <option value="">Select a saved segment</option>
                {segments.map((segment) => (
                  <option key={segment.id} value={segment.id}>
                    {segment.name}
                  </option>
                ))}
              </select>
            </div>
            {segments.length === 0 ? (
              <p className="text-sm text-[var(--muted-foreground)]">
                No saved segments yet. Create one under Audiences, then return here.
              </p>
            ) : segmentLoading ? (
              <p className="text-sm text-[var(--muted-foreground)]">Loading eligible contacts…</p>
            ) : segmentPreview ? (
              <div className="space-y-2 rounded-md border border-[var(--border)] p-3 text-sm">
                <div className="flex flex-wrap gap-2">
                  <Badge>Matched {segmentPreview.matched}</Badge>
                  <Badge>Eligible {segmentPreview.eligible}</Badge>
                  <Badge>Excluded {segmentPreview.excluded}</Badge>
                </div>
                {segmentPreview.contacts.length > 0 && (
                  <p className="text-xs text-[var(--muted-foreground)]">
                    Sample: {segmentPreview.contacts.map((c) => c.name).join(", ")}
                  </p>
                )}
                <p className="text-xs text-[var(--muted-foreground)]">
                  Eligible contacts already match {meta.label} consent and suppression rules.
                </p>
              </div>
            ) : segmentId ? (
              <p className="text-sm text-[var(--muted-foreground)]">Could not preview this segment.</p>
            ) : null}
          </div>
        ) : (
          <div className="space-y-2">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <p className="text-xs text-[var(--muted-foreground)]">
                CSV columns: name, phone, email (header optional).{" "}
                {meta.needsPhone ? "Phone is required for this channel." : null}
                {meta.needsEmail ? " Email is required for this channel." : null}
              </p>
              <button
                type="button"
                onClick={downloadAudienceSample}
                className="shrink-0 text-xs font-medium text-[var(--primary)] underline-offset-2 hover:underline"
              >
                Download sample CSV
              </button>
            </div>
            <textarea
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              rows={6}
              className="w-full rounded-md border border-[var(--border)] bg-card px-3 py-2 font-mono text-xs"
              required
            />
            <p className="text-sm text-[var(--muted-foreground)]">
              Parsed: <strong>{importedRows.length}</strong>
              {" · "}
              Valid for {meta.label}: <strong>{importValidation.ok.length}</strong>
              {importValidation.errors.length > 0 ? (
                <>
                  {" · "}
                  Invalid: <strong>{importValidation.errors.length}</strong>
                </>
              ) : null}
            </p>
            {importValidation.errors.length > 0 && (
              <ul className="list-disc space-y-0.5 pl-4 text-xs text-destructive">
                {importValidation.errors.slice(0, 5).map((err) => (
                  <li key={err}>{err}</li>
                ))}
                {importValidation.errors.length > 5 ? (
                  <li>+{importValidation.errors.length - 5} more</li>
                ) : null}
              </ul>
            )}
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
          Send now
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="quiet_start">Quiet hours start</Label>
            <Input
              id="quiet_start"
              type="time"
              value={quietStart}
              onChange={(e) => setQuietStart(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="quiet_end">Quiet hours end</Label>
            <Input
              id="quiet_end"
              type="time"
              value={quietEnd}
              onChange={(e) => setQuietEnd(e.target.value)}
            />
          </div>
        </div>
        <p className="text-xs text-[var(--muted-foreground)]">
          Optional. Uses Asia/Kolkata. Messages stay queued during quiet hours.
        </p>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={confirmLaunch}
            onChange={(e) => setConfirmLaunch(e.target.checked)}
          />
          I confirm the audience, channel consent, and wallet estimate. Provider acceptance is not
          delivery.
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

      <div className="flex flex-wrap gap-2">
        {editing ? (
          <Button
            type="button"
            variant="outline"
            disabled={pending}
            onClick={() => void submitCampaign(true)}
          >
            {pending ? "Saving…" : "Save draft"}
          </Button>
        ) : null}
        <Button type="submit" disabled={pending}>
          {pending
            ? editing
              ? "Saving…"
              : "Creating…"
            : sendNow
              ? editing
                ? "Save & send"
                : "Create & send"
              : editing
                ? "Save & schedule"
                : "Schedule campaign"}
        </Button>
      </div>
    </form>
  );
}
