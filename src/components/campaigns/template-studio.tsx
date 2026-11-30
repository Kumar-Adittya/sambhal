"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { CAMPAIGN_CHANNELS, type CampaignChannel } from "@/lib/campaigns";

export type TemplateRow = {
  id: string;
  channel: string;
  name: string;
  subject: string | null;
  body: string;
  description: string | null;
};

const DEFAULT_BODIES: Record<CampaignChannel, { subject?: string; body: string }> = {
  whatsapp: {
    body: "Hi {{name}}, this is {{business}}. We have new homes in {{city}} that match your brief. Reply YES to get options today.",
  },
  email: {
    subject: "{{business}}: new listings for you in {{city}}",
    body: "Hi {{name}},\n\nWe shortlisted properties that match your budget and locality preferences.\n\nReply to this email or WhatsApp us to schedule a visit.\n\n— {{business}}",
  },
  sms: {
    body: "Hi {{name}}, {{business}}: new property matches in your area. Call/WhatsApp us to view.",
  },
};

export function TemplateStudio({ templates }: { templates: TemplateRow[] }) {
  const router = useRouter();
  const [channel, setChannel] = useState<CampaignChannel>("whatsapp");
  const [name, setName] = useState("");
  const [subject, setSubject] = useState(DEFAULT_BODIES.whatsapp.subject || "");
  const [body, setBody] = useState(DEFAULT_BODIES.whatsapp.body);
  const [description, setDescription] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  const meta = useMemo(() => CAMPAIGN_CHANNELS.find((c) => c.id === channel)!, [channel]);
  const byChannel = useMemo(
    () => templates.filter((t) => t.channel === channel),
    [templates, channel],
  );

  function onChannelChange(next: CampaignChannel) {
    setChannel(next);
    const def = DEFAULT_BODIES[next];
    setSubject(def.subject || "");
    setBody(def.body);
    setError(null);
    setOk(null);
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    setError(null);
    setOk(null);
    try {
      const res = await fetch("/api/campaign-templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channel,
          name: name.trim(),
          subject: subject.trim(),
          body: body.trim(),
          description: description.trim() || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(typeof data.error === "string" ? data.error : "Could not save template");
        return;
      }
      setOk("Template saved");
      setName("");
      setDescription("");
      router.refresh();
    } catch {
      setError("Network error");
    } finally {
      setPending(false);
    }
  }

  async function deactivate(id: string) {
    setPending(true);
    setError(null);
    try {
      const res = await fetch("/api/campaign-templates", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(typeof data.error === "string" ? data.error : "Delete failed");
        return;
      }
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        {CAMPAIGN_CHANNELS.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => onChannelChange(c.id)}
            className={`rounded-md border px-3 py-1.5 text-sm transition ${
              channel === c.id
                ? "border-[var(--primary)] bg-[var(--primary)] text-white"
                : "border-[var(--border)] bg-card text-[var(--foreground)] hover:bg-[var(--muted)]"
            }`}
          >
            {c.label}
          </button>
        ))}
      </div>

      <form onSubmit={onSubmit} className="space-y-3">
        <div className="space-y-1.5">
          <Label htmlFor="tpl_name">
            Template name <span className="text-destructive">*</span>
          </Label>
          <Input
            id="tpl_name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={`${meta.label} welcome`}
            required
          />
        </div>

        {meta.needsSubject && (
          <div className="space-y-1.5">
            <Label htmlFor="tpl_subject">
              Subject <span className="text-destructive">*</span>
            </Label>
            <Input
              id="tpl_subject"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              required
            />
          </div>
        )}

        <div className="space-y-1.5">
          <Label htmlFor="tpl_body">
            Message body <span className="text-destructive">*</span>
          </Label>
          <textarea
            id="tpl_body"
            value={body}
            onChange={(e) => setBody(e.target.value)}
            required
            rows={5}
            className="w-full rounded-md border border-[var(--border)] bg-card px-3 py-2 text-sm"
          />
          <p className="text-xs text-[var(--muted-foreground)]">Placeholders: {meta.placeholders}</p>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="tpl_desc">Description (optional)</Label>
          <Input
            id="tpl_desc"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="When to use this template"
          />
        </div>

        {error && <p className="text-sm text-destructive">{error}</p>}
        {ok && <p className="text-sm text-success">{ok}</p>}

        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : `Save ${meta.label} template`}
        </Button>
      </form>

      <div className="space-y-2 border-t border-[var(--border)] pt-4">
        <p className="text-sm font-medium text-[var(--foreground)]">
          Saved {meta.label} templates ({byChannel.length})
        </p>
        {byChannel.length === 0 ? (
          <p className="text-sm text-[var(--muted-foreground)]">None yet — create one above.</p>
        ) : (
          <ul className="space-y-2">
            {byChannel.map((t) => (
              <li
                key={t.id}
                className="rounded-md border border-[var(--border)] bg-[var(--muted)]/40 p-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-medium text-sm">{t.name}</p>
                    {t.subject && (
                      <p className="text-xs text-[var(--muted-foreground)]">Subject: {t.subject}</p>
                    )}
                    <p className="mt-1 whitespace-pre-wrap text-xs text-[var(--foreground)]/80">
                      {t.body}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <Badge>{t.channel}</Badge>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={pending}
                      onClick={() => deactivate(t.id)}
                    >
                      Remove
                    </Button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
