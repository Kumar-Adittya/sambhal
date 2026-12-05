"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { BookOpen, Bot, FileText, MessageCircle, Paperclip, Send, UserRound } from "lucide-react";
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

function statusTone(status: string | null | undefined) {
  const s = (status || "open").toLowerCase();
  if (s === "pending") return "bg-[var(--warning-soft)] text-[var(--warning)]";
  if (s === "assigned") return "bg-[var(--brand-soft)] text-[var(--brand-soft-foreground)]";
  if (s === "resolved") return "bg-[var(--muted)] text-[var(--muted-foreground)]";
  return "bg-[var(--success-soft)] text-[var(--success)]";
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
  customerName,
  waId,
  propertyTitle,
  propertyLocality,
  assigneeName,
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
  customerName?: string | null;
  waId?: string;
  propertyTitle?: string | null;
  propertyLocality?: string | null;
  assigneeName?: string | null;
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
  const currentStatus = inboxStatus || (status === "human" ? "open" : status);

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
    <div className="flex h-full min-h-0 flex-col">
      <div className="shrink-0 border-b border-[var(--border)] px-4 py-3 md:px-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate text-base font-semibold text-[var(--foreground)]">
                {customerName || waId || "Conversation"}
              </h2>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-medium capitalize ${statusTone(currentStatus)}`}
              >
                {currentStatus}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-[var(--muted-foreground)]">
              {[waId, propertyLocality || propertyTitle].filter(Boolean).join(" · ")}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {status !== "human" ? (
              <Button size="sm" disabled={pending} onClick={() => act("takeover")}>
                <UserRound className="h-3.5 w-3.5" />
                Take over
              </Button>
            ) : (
              <Button
                size="sm"
                variant="secondary"
                disabled={pending}
                onClick={() => act("release")}
              >
                <Bot className="h-3.5 w-3.5" />
                Release to bot
              </Button>
            )}
            <span className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--muted)]/50 px-2.5 py-1.5 text-xs text-[var(--foreground)]">
              <UserRound className="h-3.5 w-3.5 text-[var(--muted-foreground)]" />
              {assigneeName || "Unassigned"}
            </span>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-1.5 text-[11px] text-[var(--muted-foreground)]">
            Status
            <select
              value={INBOX_STATUSES.includes(currentStatus as (typeof INBOX_STATUSES)[number]) ? currentStatus : "open"}
              disabled={pending}
              onChange={(e) => act("status", { inbox_status: e.target.value })}
              className="h-7 rounded-md border border-[var(--border)] bg-[var(--card)] px-2 text-[11px] capitalize text-[var(--foreground)]"
            >
              {INBOX_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            disabled={pending}
            onClick={() => act("follow_up", { follow_up_required: !followUpRequired })}
            className={`h-7 rounded-md border px-2.5 text-[11px] ${
              followUpRequired
                ? "border-[var(--hot)] bg-[var(--hot-soft)] text-[var(--hot)]"
                : "border-[var(--border)] text-[var(--muted-foreground)] hover:bg-[var(--muted)]"
            }`}
          >
            {followUpRequired ? "Clear follow-up" : "Mark follow-up"}
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() => act("mark_read")}
            className="h-7 rounded-md border border-[var(--border)] px-2.5 text-[11px] text-[var(--muted-foreground)] hover:bg-[var(--muted)]"
          >
            Mark read
          </button>
        </div>
      </div>

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-[var(--muted)]/35 p-4 md:p-5">
        {messages.length === 0 && (
          <p className="text-sm text-[var(--muted-foreground)]">No messages in this thread.</p>
        )}
        {messages.map((m) => (
          <div
            key={m.id}
            className={`max-w-[78%] rounded-2xl px-3.5 py-2.5 text-sm shadow-xs ${
              m.direction === "outbound"
                ? "ml-auto rounded-br-md bg-[var(--brand-soft)] text-[var(--foreground)]"
                : m.direction === "note"
                  ? "mx-auto w-full max-w-none rounded-xl border border-dashed border-[var(--warning)]/40 bg-[var(--warning-soft)] text-[var(--muted-foreground)]"
                  : "rounded-bl-md border border-[var(--border)] bg-[var(--card)]"
            }`}
          >
            {m.direction === "note" && (
              <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-[var(--warning)]">
                Internal note
              </p>
            )}
            <p className="whitespace-pre-wrap leading-relaxed">{m.body}</p>
            {m.attachment_url && (
              <p className="mt-1 text-[10px] text-[var(--muted-foreground)]">
                Attachment ({m.attachment_type || "file"}): {m.attachment_url}
              </p>
            )}
            <p className="mt-1.5 text-[10px] text-[var(--muted-foreground)]">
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
              <p className="mt-1 text-[10px] text-[var(--destructive)]">{m.error_message}</p>
            )}
          </div>
        ))}
      </div>

      <div className="shrink-0 border-t border-[var(--border)] bg-[var(--card)] p-3 md:p-4">
        <div className="space-y-3 rounded-xl border border-[var(--border)] bg-[var(--background)] p-3">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setModal("templates")}
              className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium ${
                selectedTemplates.length
                  ? "border-[var(--primary)] bg-[var(--brand-soft)] text-[var(--primary)]"
                  : "border-[var(--border)] bg-[var(--card)] text-[var(--foreground)] hover:bg-[var(--muted)]"
              }`}
            >
              <MessageCircle className="h-3.5 w-3.5" />
              Templates
              {selectedTemplates.length > 0 ? ` · ${selectedTemplates.length}` : ""}
            </button>
            <button
              type="button"
              onClick={() => setModal("brochures")}
              className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium ${
                selectedBrochures.length
                  ? "border-[var(--primary)] bg-[var(--brand-soft)] text-[var(--primary)]"
                  : "border-[var(--border)] bg-[var(--card)] text-[var(--foreground)] hover:bg-[var(--muted)]"
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" />
              Brochures
              {selectedBrochures.length > 0 ? ` · ${selectedBrochures.length}` : ""}
            </button>
            <button
              type="button"
              onClick={() => setModal("quotations")}
              className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium ${
                selectedQuotations.length
                  ? "border-[var(--primary)] bg-[var(--brand-soft)] text-[var(--primary)]"
                  : "border-[var(--border)] bg-[var(--card)] text-[var(--foreground)] hover:bg-[var(--muted)]"
              }`}
            >
              <FileText className="h-3.5 w-3.5" />
              Quotes
              {selectedQuotations.length > 0 ? ` · ${selectedQuotations.length}` : ""}
            </button>
          </div>

          {composedExtras ? (
            <div className="rounded-lg border border-dashed border-[var(--border)] bg-[var(--muted)]/40 p-3">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-medium text-[var(--foreground)]">
                  Draft preview · {draftCount} selected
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
            className="w-full resize-none rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-2.5 text-sm outline-none focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--ring)]/25"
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

        {lastError && <p className="mt-2 text-sm text-[var(--destructive)]">{lastError}</p>}

        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={2}
            placeholder="Internal note (team only)…"
            className="flex-1 rounded-lg border border-dashed border-[var(--border)] bg-[var(--muted)]/30 px-3 py-2 text-sm outline-none focus:border-[var(--primary)]"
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
