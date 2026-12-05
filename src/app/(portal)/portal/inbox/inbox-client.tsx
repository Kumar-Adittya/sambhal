"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { BookOpen, FileText, MessageCircle, Paperclip, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatDateTime, formatInr } from "@/lib/utils";
import {
  BrochuresModal,
  QuotationsModal,
  TemplatesModal,
  type BrochureOption,
  type QuotationOption,
  type QuickReply,
} from "./inbox-compose-modals";

type Message = {
  id: string;
  direction: string;
  body: string;
  is_automated: boolean;
  created_at: string;
  delivery_status?: string | null;
  error_message?: string | null;
  attachment_url?: string | null;
  attachment_type?: string | null;
};

const INBOX_STATUSES = ["open", "pending", "assigned", "resolved"] as const;

function siteOrigin() {
  if (typeof window === "undefined") return "";
  return window.location.origin;
}

export function InboxClient({
  conversationId,
  messages,
  quickReplies,
  status,
  inboxStatus,
  followUpRequired,
  accountSlug,
  brochures,
  quotations,
}: {
  conversationId: string;
  messages: Message[];
  quickReplies: QuickReply[];
  status: string;
  inboxStatus?: string | null;
  followUpRequired?: boolean;
  accountSlug: string;
  brochures: BrochureOption[];
  quotations: QuotationOption[];
}) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [note, setNote] = useState("");
  const [pending, setPending] = useState(false);
  const [lastError, setLastError] = useState<string | null>(null);
  const [selectedTemplates, setSelectedTemplates] = useState<string[]>([]);
  const [selectedBrochures, setSelectedBrochures] = useState<string[]>([]);
  const [selectedQuotations, setSelectedQuotations] = useState<string[]>([]);
  const [modal, setModal] = useState<"templates" | "brochures" | "quotations" | null>(null);

  useEffect(() => {
    const t = setInterval(() => router.refresh(), 8000);
    return () => clearInterval(t);
  }, [router, conversationId]);

  useEffect(() => {
    setSelectedTemplates([]);
    setSelectedBrochures([]);
    setSelectedQuotations([]);
    setText("");
    setNote("");
    setLastError(null);
    setModal(null);
  }, [conversationId]);

  const composedExtras = useMemo(() => {
    const parts: string[] = [];
    for (const id of selectedTemplates) {
      const q = quickReplies.find((r) => r.id === id);
      if (q?.body) parts.push(q.body);
    }
    const origin = siteOrigin();
    for (const id of selectedBrochures) {
      const b = brochures.find((x) => x.id === id);
      if (!b) continue;
      const title = b.listing_title || "Property brochure";
      const url = `${origin}/site/${accountSlug}/brochure/${b.public_token}`;
      parts.push(`Brochure — ${title}\n${url}`);
    }
    for (const id of selectedQuotations) {
      const q = quotations.find((x) => x.id === id);
      if (!q) continue;
      const title = q.listing_title || "Property";
      parts.push(
        `Quotation ${q.quotation_number} — ${title}\nTotal: ${formatInr(q.total)}\nI can also send a formal PDF if you need one.`,
      );
    }
    return parts.join("\n\n");
  }, [
    selectedTemplates,
    selectedBrochures,
    selectedQuotations,
    quickReplies,
    brochures,
    quotations,
    accountSlug,
  ]);

  const draftCount =
    selectedTemplates.length + selectedBrochures.length + selectedQuotations.length;

  function mergeIntoDraft(extra: string) {
    setText((prev) => [prev.trim(), extra.trim()].filter(Boolean).join("\n\n"));
  }

  async function act(action: string, extra: Record<string, unknown> = {}) {
    setPending(true);
    setLastError(null);
    try {
      const res = await fetch("/api/inbox", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversation_id: conversationId, action, ...extra }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || data.ok === false) {
        setLastError(data.error || "Request failed");
      }
      if (action === "reply") {
        setText("");
        setSelectedTemplates([]);
        setSelectedBrochures([]);
        setSelectedQuotations([]);
      }
      if (action === "note") setNote("");
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  async function sendComposed() {
    const body = [text.trim(), composedExtras].filter(Boolean).join("\n\n").trim();
    if (!body) return;
    const firstBrochure = brochures.find((b) => selectedBrochures.includes(b.id));
    await act("reply", {
      body,
      attachment_url: firstBrochure
        ? `${siteOrigin()}/site/${accountSlug}/brochure/${firstBrochure.public_token}`
        : undefined,
      attachment_type: firstBrochure ? "brochure" : undefined,
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {status !== "human" ? (
          <Button size="sm" disabled={pending} onClick={() => act("takeover")}>
            Take over
          </Button>
        ) : (
          <Button size="sm" variant="secondary" disabled={pending} onClick={() => act("release")}>
            Release to bot
          </Button>
        )}
        <Button
          size="sm"
          variant="secondary"
          disabled={pending}
          onClick={() => act("follow_up", { follow_up_required: !followUpRequired })}
        >
          {followUpRequired ? "Clear follow-up" : "Mark follow-up"}
        </Button>
        <Button size="sm" variant="secondary" disabled={pending} onClick={() => act("mark_read")}>
          Mark read
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-[var(--muted-foreground)]">Status</span>
        {INBOX_STATUSES.map((s) => (
          <button
            key={s}
            type="button"
            disabled={pending}
            onClick={() => act("status", { inbox_status: s })}
            className={`rounded-md border px-2 py-1 text-xs capitalize ${
              (inboxStatus || status) === s
                ? "border-[var(--primary)] bg-[var(--brand-soft)] text-[var(--primary)]"
                : "border-[var(--border)] hover:bg-[var(--muted)]"
            }`}
          >
            {s}
          </button>
        ))}
      </div>

      <div className="max-h-[420px] space-y-3 overflow-y-auto rounded-lg border border-[var(--border)] bg-[var(--muted)]/60 p-4">
        {messages.length === 0 && (
          <p className="text-sm text-[var(--muted-foreground)]">No messages in this thread.</p>
        )}
        {messages.map((m) => (
          <div
            key={m.id}
            className={`max-w-[85%] rounded-lg px-3 py-2 text-sm ${
              m.direction === "outbound"
                ? "ml-auto bg-[var(--brand-soft)] text-[var(--foreground)]"
                : m.direction === "note"
                  ? "mx-auto w-full max-w-none border border-dashed border-amber-300/70 bg-amber-50 text-[var(--muted-foreground)]"
                  : "border border-[var(--border)] bg-card"
            }`}
          >
            {m.direction === "note" && (
              <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-amber-700/80">
                Internal note
              </p>
            )}
            <p className="whitespace-pre-wrap">{m.body}</p>
            {m.attachment_url && (
              <p className="mt-1 text-[10px] text-[var(--muted-foreground)]">
                Attachment ({m.attachment_type || "file"}): {m.attachment_url}
              </p>
            )}
            <p className="mt-1 text-[10px] text-[var(--muted-foreground)]">
              {formatDateTime(m.created_at)}
              {m.is_automated ? " · bot" : ""}
              {m.delivery_status ? ` · ${m.delivery_status}` : ""}
            </p>
            {m.delivery_status === "failed" && (
              <Button
                size="sm"
                variant="secondary"
                className="mt-2"
                disabled={pending}
                onClick={() => act("retry", { message_id: m.id })}
              >
                Retry send
              </Button>
            )}
            {m.error_message && (
              <p className="mt-1 text-[10px] text-[var(--destructive-soft)] text-red-200">
                {m.error_message}
              </p>
            )}
          </div>
        ))}
      </div>

      <div className="space-y-3 rounded-xl border border-[var(--border)] bg-[var(--card)] p-3">
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setModal("templates")}
            className={selectedTemplates.length ? "border-[var(--primary)] bg-[var(--brand-soft)]" : ""}
          >
            <MessageCircle className="h-4 w-4" />
            Templates
            {selectedTemplates.length > 0 ? ` · ${selectedTemplates.length}` : ""}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setModal("brochures")}
            className={selectedBrochures.length ? "border-[var(--primary)] bg-[var(--brand-soft)]" : ""}
          >
            <BookOpen className="h-4 w-4" />
            Brochures
            {selectedBrochures.length > 0 ? ` · ${selectedBrochures.length}` : ""}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setModal("quotations")}
            className={
              selectedQuotations.length ? "border-[var(--primary)] bg-[var(--brand-soft)]" : ""
            }
          >
            <FileText className="h-4 w-4" />
            Quotes
            {selectedQuotations.length > 0 ? ` · ${selectedQuotations.length}` : ""}
          </Button>
        </div>

        {composedExtras ? (
          <div className="rounded-lg border border-dashed border-[var(--border)] bg-[var(--muted)]/50 p-3">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-medium text-[var(--foreground)]">
                Draft attachments · {draftCount} selected
              </p>
              <button
                type="button"
                className="text-xs text-[var(--primary)] underline-offset-2 hover:underline"
                onClick={() => {
                  setSelectedTemplates([]);
                  setSelectedBrochures([]);
                  setSelectedQuotations([]);
                }}
              >
                Clear selections
              </button>
            </div>
            <pre className="max-h-28 overflow-y-auto whitespace-pre-wrap font-sans text-xs text-[var(--muted-foreground)]">
              {composedExtras}
            </pre>
          </div>
        ) : null}

        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={3}
          placeholder="Write a reply…"
          className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm outline-none focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--ring)]/30"
        />

        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="inline-flex items-center gap-1.5 text-xs text-[var(--muted-foreground)]">
            <Paperclip className="h-3.5 w-3.5" />
            Enter a reply, then review before sending.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              disabled={!composedExtras}
              onClick={() => {
                if (!composedExtras) return;
                mergeIntoDraft(composedExtras);
                setSelectedTemplates([]);
                setSelectedBrochures([]);
                setSelectedQuotations([]);
              }}
            >
              <Send className="h-4 w-4" />
              Add to preview
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={pending || (!text.trim() && !composedExtras)}
              onClick={() => void sendComposed()}
            >
              Send on WhatsApp
            </Button>
          </div>
        </div>
      </div>

      {lastError && <p className="text-sm text-[var(--destructive)]">{lastError}</p>}

      <div className="flex flex-col gap-2 sm:flex-row">
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          rows={2}
          placeholder="Internal note (team only)…"
          className="flex-1 rounded-md border border-dashed border-[var(--border)] bg-card px-3 py-2 text-sm"
        />
        <Button
          variant="secondary"
          disabled={pending || !note.trim()}
          onClick={() => act("note", { body: note.trim() })}
          className="sm:self-end"
        >
          + Add note
        </Button>
      </div>

      {modal === "templates" ? (
        <TemplatesModal
          key={`tpl-${selectedTemplates.join(",")}`}
          open
          items={quickReplies}
          initialSelected={selectedTemplates}
          onClose={() => setModal(null)}
          onInsert={(ids) => setSelectedTemplates(ids)}
        />
      ) : null}
      {modal === "brochures" ? (
        <BrochuresModal
          key={`bro-${selectedBrochures.join(",")}`}
          open
          items={brochures}
          initialSelected={selectedBrochures}
          onClose={() => setModal(null)}
          onInsert={(ids) => setSelectedBrochures(ids)}
        />
      ) : null}
      {modal === "quotations" ? (
        <QuotationsModal
          key={`qt-${selectedQuotations.join(",")}`}
          open
          items={quotations}
          initialSelected={selectedQuotations}
          onClose={() => setModal(null)}
          onInsert={(ids) => setSelectedQuotations(ids)}
        />
      ) : null}
    </div>
  );
}
