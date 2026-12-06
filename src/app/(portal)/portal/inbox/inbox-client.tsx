"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  BookOpen,
  Bot,
  CheckCheck,
  FileText,
  Flag,
  MessageCircle,
  MoreVertical,
  NotebookPen,
  Paperclip,
  Send,
  UserRound,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  INBOX_ATTACHMENT_ACCEPT,
  INBOX_ATTACHMENT_MAX_BYTES,
  isImageAttachmentType,
  isPdfAttachmentType,
} from "@/lib/inbox/attachments";
import { formatDateTime, formatInr } from "@/lib/utils";
import {
  BrochuresModal,
  QuotationsModal,
  TemplatesModal,
  type BrochureOption,
  type QuotationOption,
  type QuickReply,
} from "./inbox-compose-modals";
import { LeadDetailsModal } from "./inbox-lead-modal";

type PendingAttachment = {
  url: string;
  type: string;
  name: string;
  size: number;
};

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
  created_by_user_id?: string | null;
  author_name?: string | null;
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
  if (s === "bot" || s === "human") return "bg-[var(--brand-soft)] text-[var(--brand-soft-foreground)]";
  return "bg-[var(--success-soft)] text-[var(--success)]";
}

function initials(name: string | null | undefined, phone: string | null | undefined) {
  const raw = (name || phone || "?").trim();
  const parts = raw.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0]![0]}${parts[1]![0]}`.toUpperCase();
  return raw.slice(0, 2).toUpperCase();
}

function formatPhoneDisplay(phone: string | null | undefined) {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) {
    return `+91 ${digits.slice(2, 7)} ${digits.slice(7)}`;
  }
  if (digits.length === 10) return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
  return phone.startsWith("+") ? phone : `+${phone}`;
}

export function InboxClient({
  conversationId,
  messages: initialMessages,
  messagesHasMore = false,
  messagesNextBefore = null,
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
  assignedToUserId = null,
  leadId = null,
  leadSource,
  budgetMin,
  budgetMax,
  agents = [],
}: {
  conversationId: string;
  messages: Message[];
  messagesHasMore?: boolean;
  messagesNextBefore?: string | null;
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
  assignedToUserId?: string | null;
  leadId?: string | null;
  leadSource?: string | null;
  budgetMin?: number | null;
  budgetMax?: number | null;
  agents?: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [messages, setMessages] = useState(initialMessages);
  const [hasMoreMessages, setHasMoreMessages] = useState(messagesHasMore);
  const [nextBefore, setNextBefore] = useState<string | null>(messagesNextBefore);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [text, setText] = useState("");
  const [note, setNote] = useState("");
  const [pending, setPending] = useState(false);
  const [brochureCatalog, setBrochureCatalog] = useState(brochures);
  const [quotationCatalog, setQuotationCatalog] = useState(quotations);
  const [lastError, setLastError] = useState<string | null>(null);
  const [selectedTemplates, setSelectedTemplates] = useState<string[]>([]);
  const [selectedBrochures, setSelectedBrochures] = useState<string[]>([]);
  const [selectedQuotations, setSelectedQuotations] = useState<string[]>([]);
  const [modal, setModal] = useState<"templates" | "brochures" | "quotations" | null>(null);
  const [leadOpen, setLeadOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  const [attachment, setAttachment] = useState<PendingAttachment | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const t = setInterval(() => router.refresh(), 8000);
    return () => clearInterval(t);
  }, [router, conversationId]);

  useEffect(() => {
    setMessages(initialMessages);
    setHasMoreMessages(messagesHasMore);
    setNextBefore(messagesNextBefore);
  }, [initialMessages, messagesHasMore, messagesNextBefore]);

  useEffect(() => {
    setBrochureCatalog(brochures);
  }, [brochures]);

  useEffect(() => {
    setQuotationCatalog(quotations);
  }, [quotations]);

  useEffect(() => {
    setSelectedTemplates([]);
    setSelectedBrochures([]);
    setSelectedQuotations([]);
    setText("");
    setNote("");
    setLastError(null);
    setModal(null);
    setLeadOpen(false);
    setMoreOpen(false);
    setNoteOpen(false);
    setAttachment(null);
    setUploading(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }, [conversationId]);

  const composedExtras = useMemo(() => {
    const parts: string[] = [];
    for (const id of selectedTemplates) {
      const q = quickReplies.find((r) => r.id === id);
      if (q?.body) parts.push(q.body);
    }
    const origin = siteOrigin();
    for (const id of selectedBrochures) {
      const b = brochureCatalog.find((x) => x.id === id);
      if (!b) continue;
      const title = b.listing_title || "Property brochure";
      const url = `${origin}/site/${accountSlug}/brochure/${b.public_token}`;
      parts.push(`Brochure — ${title}\n${url}`);
    }
    for (const id of selectedQuotations) {
      const q = quotationCatalog.find((x) => x.id === id);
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
    brochureCatalog,
    quotationCatalog,
    accountSlug,
  ]);

  const draftCount =
    selectedTemplates.length + selectedBrochures.length + selectedQuotations.length;
  const currentStatus = inboxStatus || (status === "human" ? "open" : status === "bot" ? "open" : status);
  const displayStatus = INBOX_STATUSES.includes(
    currentStatus as (typeof INBOX_STATUSES)[number],
  )
    ? currentStatus
    : "open";
  const phoneLabel = formatPhoneDisplay(waId);
  const propertyLine = [propertyTitle, propertyLocality].filter(Boolean).join(", ") || null;
  const subtitle = [phoneLabel, propertyLine || propertyLocality || propertyTitle]
    .filter(Boolean)
    .join(" · ");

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
      const failed = !res.ok || data.ok === false;
      if (failed) {
        setLastError(data.error || "Request failed");
        // Preserve composer draft on send failure.
        return false;
      }
      if (action === "reply") {
        setText("");
        setSelectedTemplates([]);
        setSelectedBrochures([]);
        setSelectedQuotations([]);
        setAttachment(null);
        if (fileInputRef.current) fileInputRef.current.value = "";
      }
      if (action === "note") {
        setNote("");
        setNoteOpen(false);
      }
      router.refresh();
      return true;
    } finally {
      setPending(false);
    }
  }

  async function loadOlderMessages() {
    if (!hasMoreMessages || !nextBefore || loadingOlder) return;
    setLoadingOlder(true);
    try {
      const params = new URLSearchParams({
        conversation_id: conversationId,
        before: nextBefore,
        limit: "50",
      });
      const res = await fetch(`/api/inbox/messages?${params}`);
      const data = (await res.json()) as {
        messages?: Message[];
        has_more?: boolean;
        next_before?: string | null;
      };
      if (res.ok && Array.isArray(data.messages)) {
        setMessages((prev) => {
          const seen = new Set(prev.map((m) => m.id));
          return [...data.messages!.filter((m) => !seen.has(m.id)), ...prev];
        });
        setHasMoreMessages(Boolean(data.has_more));
        setNextBefore(data.next_before ?? null);
      }
    } finally {
      setLoadingOlder(false);
    }
  }

  async function onPickAttachment(file: File | null) {
    if (!file) return;
    setLastError(null);
    if (file.size > INBOX_ATTACHMENT_MAX_BYTES) {
      setLastError(`File must be under ${Math.round(INBOX_ATTACHMENT_MAX_BYTES / (1024 * 1024))}MB.`);
      return;
    }
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/inbox/upload", { method: "POST", body: fd });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        url?: string;
        type?: string;
        name?: string;
        size?: number;
      };
      if (!res.ok || !data.ok || !data.url || !data.type) {
        setLastError(data.error || "Upload failed");
        return;
      }
      setAttachment({
        url: data.url,
        type: data.type,
        name: data.name || file.name,
        size: data.size || file.size,
      });
    } catch {
      setLastError("Upload failed");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function sendComposed() {
    const body = [text.trim(), composedExtras].filter(Boolean).join("\n\n").trim();
    if (!body && !attachment) return;
    const firstBrochure = brochureCatalog.find((b) => selectedBrochures.includes(b.id));
    const approvedTpl = selectedTemplates
      .map((id) => quickReplies.find((r) => r.id === id))
      .find(
        (t) =>
          t?.source === "wa_template" &&
          (t.status === "approved" || t.status === "demo") &&
          t.inbox_sendable !== false,
      );
    const blockedTpl = selectedTemplates
      .map((id) => quickReplies.find((r) => r.id === id))
      .find((t) => t?.source === "wa_template" && t.inbox_sendable === false);
    if (blockedTpl && !approvedTpl) {
      setLastError(
        blockedTpl.inbox_send_error ||
          "Selected Meta template needs carousel/media and cannot be sent from inbox. Use hello_world or plain text.",
      );
      return;
    }
    await act("reply", {
      body: body || undefined,
      attachment_url: attachment?.url
        ? attachment.url
        : firstBrochure
          ? `${siteOrigin()}/site/${accountSlug}/brochure/${firstBrochure.public_token}`
          : undefined,
      attachment_type: attachment?.type
        ? attachment.type
        : firstBrochure
          ? "brochure"
          : undefined,
      brochure_ids: selectedBrochures,
      quotation_ids: selectedQuotations,
      template_name: approvedTpl?.title,
      template_language: approvedTpl?.language || undefined,
      template_variables: Array.isArray(approvedTpl?.variables)
        ? approvedTpl?.variables
        : undefined,
      uses_approved_template: Boolean(approvedTpl),
    });
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="shrink-0 border-b border-[var(--border)] bg-[var(--muted)]/30 px-3 py-2 md:px-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex min-w-0 items-start gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--brand-soft)] text-xs font-semibold text-[var(--brand-soft-foreground)]">
              {initials(customerName, waId)}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate text-sm font-semibold text-[var(--foreground)]">
                  {customerName || waId || "Conversation"}
                </h2>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-medium capitalize ${statusTone(displayStatus)}`}
                >
                  {displayStatus}
                </span>
              </div>
              {subtitle ? (
                <p className="mt-0.5 truncate text-[11px] text-[var(--muted-foreground)]">{subtitle}</p>
              ) : null}
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                {status !== "human" ? (
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => act("takeover")}
                    className="inline-flex h-7 items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--card)] px-2 text-[11px] font-medium text-[var(--foreground)] hover:bg-[var(--muted)]"
                  >
                    <UserRound className="h-3.5 w-3.5" />
                    Take over
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => act("release")}
                    className="inline-flex h-7 items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--card)] px-2 text-[11px] font-medium text-[var(--foreground)] hover:bg-[var(--muted)]"
                  >
                    <Bot className="h-3.5 w-3.5" />
                    Release to bot
                  </button>
                )}
                <span className="hidden h-3.5 w-px bg-[var(--border)] sm:inline-block" aria-hidden />
                <span className="inline-flex items-center gap-1 text-[11px] text-[var(--foreground)]">
                  <UserRound className="h-3.5 w-3.5 text-[var(--muted-foreground)]" />
                  {assigneeName || "Unassigned"}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-col items-end gap-2">
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                disabled={pending}
                title={followUpRequired ? "Clear follow-up" : "Mark follow-up"}
                aria-label={followUpRequired ? "Clear follow-up" : "Mark follow-up"}
                onClick={() => act("follow_up", { follow_up_required: !followUpRequired })}
                className={`rounded-md p-2 ${
                  followUpRequired
                    ? "bg-[var(--hot-soft)] text-[var(--hot)]"
                    : "text-[var(--muted-foreground)] hover:bg-[var(--muted)] hover:text-[var(--foreground)]"
                }`}
              >
                <Flag className="h-4 w-4" fill={followUpRequired ? "currentColor" : "none"} />
              </button>
              <button
                type="button"
                disabled={pending}
                title="Mark read"
                aria-label="Mark read"
                onClick={() => act("mark_read")}
                className="rounded-md p-2 text-[var(--muted-foreground)] hover:bg-[var(--muted)] hover:text-[var(--foreground)]"
              >
                <CheckCheck className="h-4 w-4" />
              </button>
              <button
                type="button"
                title="Lead details"
                aria-label="Lead details"
                onClick={() => {
                  setMoreOpen(false);
                  setLeadOpen(true);
                }}
                className="rounded-md p-2 text-[var(--muted-foreground)] hover:bg-[var(--muted)] hover:text-[var(--foreground)]"
              >
                <UserRound className="h-4 w-4" />
              </button>
              <div className="relative">
                <button
                  type="button"
                  title="More actions"
                  aria-label="More actions"
                  aria-expanded={moreOpen}
                  onClick={() => setMoreOpen((v) => !v)}
                  className="rounded-md p-2 text-[var(--muted-foreground)] hover:bg-[var(--muted)] hover:text-[var(--foreground)]"
                >
                  <MoreVertical className="h-4 w-4" />
                </button>
                {moreOpen ? (
                  <div className="absolute right-0 z-20 mt-1 w-52 overflow-hidden rounded-md border border-[var(--border)] bg-[var(--card)] py-1 shadow-lg">
                    <button
                      type="button"
                      className="block w-full px-3 py-2 text-left text-xs hover:bg-[var(--muted)]"
                      onClick={() => {
                        setMoreOpen(false);
                        setLeadOpen(true);
                      }}
                    >
                      Open lead details
                    </button>
                    {leadId ? (
                      <a
                        href={`/portal/leads/${leadId}`}
                        className="block w-full px-3 py-2 text-left text-xs hover:bg-[var(--muted)]"
                        onClick={() => setMoreOpen(false)}
                      >
                        Open linked lead
                      </a>
                    ) : null}
                    <div className="border-t border-[var(--border)] px-3 py-2">
                      <p className="mb-1 text-[10px] font-medium text-[var(--muted-foreground)]">
                        Assign agent
                      </p>
                      <select
                        disabled={pending}
                        value={assignedToUserId || ""}
                        className="h-7 w-full rounded border border-[var(--border)] bg-[var(--background)] px-1 text-[11px]"
                        onChange={(e) => {
                          const value = e.target.value || null;
                          void act("assign", { assigned_to_user_id: value });
                          setMoreOpen(false);
                        }}
                      >
                        <option value="">Unassigned</option>
                        {agents.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <button
                      type="button"
                      className="block w-full px-3 py-2 text-left text-xs hover:bg-[var(--muted)]"
                      disabled={pending}
                      onClick={() => {
                        setMoreOpen(false);
                        void act("follow_up", { follow_up_required: !followUpRequired });
                      }}
                    >
                      {followUpRequired ? "Clear follow-up" : "Mark follow-up"}
                    </button>
                    <button
                      type="button"
                      className="block w-full px-3 py-2 text-left text-xs hover:bg-[var(--muted)]"
                      disabled={pending}
                      onClick={() => {
                        setMoreOpen(false);
                        void act("mark_read");
                      }}
                    >
                      Mark read
                    </button>
                  </div>
                ) : null}
              </div>
            </div>
            <select
              value={displayStatus}
              disabled={pending}
              onChange={(e) => act("status", { inbox_status: e.target.value })}
              className="h-8 min-w-[7.5rem] rounded-md border border-[var(--border)] bg-[var(--card)] px-2 text-xs capitalize text-[var(--foreground)]"
              aria-label="Conversation status"
            >
              {INBOX_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto bg-[var(--muted)]/35 px-4 py-3 md:px-5">
        {hasMoreMessages ? (
          <div className="flex justify-center">
            <button
              type="button"
              disabled={loadingOlder}
              onClick={() => void loadOlderMessages()}
              className="rounded-md border border-[var(--border)] bg-[var(--card)] px-3 py-1.5 text-[11px] font-medium text-[var(--muted-foreground)] hover:bg-[var(--muted)] disabled:opacity-60"
            >
              {loadingOlder ? "Loading…" : "Load older messages"}
            </button>
          </div>
        ) : null}
        {messages.length === 0 && (
          <p className="text-sm text-[var(--muted-foreground)]">No messages in this thread.</p>
        )}
        {messages.map((m) => (
          <div
            key={m.id}
            className={`max-w-[78%] rounded-2xl px-3 py-2 text-sm shadow-xs ${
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
                {m.author_name ? ` · ${m.author_name}` : ""}
              </p>
            )}
            {m.attachment_url && isImageAttachmentType(m.attachment_type) ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={m.attachment_url}
                alt="Attachment"
                className="mb-2 max-h-48 w-auto max-w-full rounded-lg border border-[var(--border)] object-contain"
              />
            ) : null}
            {m.attachment_url &&
            (isPdfAttachmentType(m.attachment_type) ||
              m.attachment_type === "brochure" ||
              (!isImageAttachmentType(m.attachment_type) && m.attachment_type)) ? (
              <a
                href={m.attachment_url}
                target="_blank"
                rel="noreferrer"
                className="mb-2 inline-flex max-w-full items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--card)] px-2 py-1.5 text-xs font-medium text-[var(--primary)] hover:underline"
              >
                <FileText className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">
                  {m.attachment_type === "brochure"
                    ? "Brochure"
                    : isPdfAttachmentType(m.attachment_type)
                      ? "PDF attachment"
                      : "Attachment"}
                </span>
              </a>
            ) : null}
            {m.body && !(m.body.startsWith("Attachment:") && m.attachment_url) ? (
              <p className="whitespace-pre-wrap leading-relaxed">{m.body}</p>
            ) : null}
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
              <p className="mt-1 text-[10px] text-[var(--destructive)]">{m.error_message}</p>
            )}
          </div>
        ))}
      </div>

      <div className="sticky bottom-0 z-10 shrink-0 border-t border-[var(--border)] bg-[var(--card)] px-3 py-2.5 md:px-4">
        <div className="space-y-2 rounded-lg border border-[var(--border)] bg-[var(--background)] p-2.5 shadow-sm">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setModal("templates")}
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium ${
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
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium ${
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
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium ${
                selectedQuotations.length
                  ? "border-[var(--primary)] bg-[var(--brand-soft)] text-[var(--primary)]"
                  : "border-[var(--border)] bg-[var(--card)] text-[var(--foreground)] hover:bg-[var(--muted)]"
              }`}
            >
              <FileText className="h-3.5 w-3.5" />
              Quotes
              {selectedQuotations.length > 0 ? ` · ${selectedQuotations.length}` : ""}
            </button>
            <button
              type="button"
              onClick={() => setNoteOpen((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium ${
                noteOpen || note.trim()
                  ? "border-[var(--warning)] bg-[var(--warning-soft)] text-[var(--warning)]"
                  : "border-[var(--border)] bg-[var(--card)] text-[var(--foreground)] hover:bg-[var(--muted)]"
              }`}
            >
              <NotebookPen className="h-3.5 w-3.5" />
              Internal note
            </button>
          </div>

          {noteOpen ? (
            <div className="flex items-center gap-2">
              <input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Internal note (team only)…"
                className="h-8 min-w-0 flex-1 rounded-md border border-dashed border-[var(--warning)]/50 bg-[var(--warning-soft)]/40 px-2.5 text-xs outline-none focus:border-[var(--warning)]"
              />
              <Button
                size="sm"
                variant="secondary"
                disabled={pending || !note.trim()}
                onClick={() => act("note", { body: note.trim() })}
              >
                + Add note
              </Button>
            </div>
          ) : null}

          {composedExtras ? (
            <div className="rounded-md border border-dashed border-[var(--border)] bg-[var(--muted)]/40 px-2.5 py-1.5">
              <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] font-medium text-[var(--foreground)]">
                  Draft preview · {draftCount} selected
                </p>
                <button
                  type="button"
                  className="text-[11px] text-[var(--primary)] underline-offset-2 hover:underline"
                  onClick={() => {
                    setSelectedTemplates([]);
                    setSelectedBrochures([]);
                    setSelectedQuotations([]);
                  }}
                >
                  Clear
                </button>
              </div>
              <pre className="max-h-14 overflow-y-auto whitespace-pre-wrap font-sans text-[11px] text-[var(--muted-foreground)]">
                {composedExtras}
              </pre>
            </div>
          ) : null}

          {attachment ? (
            <div className="flex items-center gap-2 rounded-md border border-dashed border-[var(--border)] bg-[var(--muted)]/30 px-2 py-1.5">
              {isImageAttachmentType(attachment.type) ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={attachment.url}
                  alt=""
                  className="h-10 w-10 shrink-0 rounded object-cover"
                />
              ) : (
                <FileText className="h-5 w-5 shrink-0 text-[var(--primary)]" />
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-medium text-[var(--foreground)]">
                  {attachment.name}
                </p>
                <p className="text-[10px] text-[var(--muted-foreground)]">
                  {(attachment.size / 1024).toFixed(0)} KB · ready to send
                </p>
              </div>
              <button
                type="button"
                aria-label="Remove attachment"
                className="rounded p-1 text-[var(--muted-foreground)] hover:bg-[var(--muted)] hover:text-[var(--foreground)]"
                onClick={() => setAttachment(null)}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : null}

          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={2}
            placeholder="Write a reply…"
            className="w-full resize-none rounded-md border border-[var(--border)] bg-[var(--card)] px-2.5 py-1.5 text-sm outline-none focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--ring)]/25"
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <input
                ref={fileInputRef}
                type="file"
                accept={INBOX_ATTACHMENT_ACCEPT}
                className="hidden"
                onChange={(e) => void onPickAttachment(e.target.files?.[0] || null)}
              />
              <button
                type="button"
                disabled={pending || uploading}
                aria-label="Attach PDF or image"
                title="Attach PDF or image"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--card)] px-2.5 text-[11px] font-medium text-[var(--foreground)] hover:bg-[var(--muted)] disabled:opacity-50"
              >
                <Paperclip className="h-3.5 w-3.5" />
                {uploading ? "Uploading…" : "Attach"}
              </button>
              <p className="text-[11px] text-[var(--muted-foreground)]">PDF or images</p>
            </div>
            <div className="flex flex-wrap gap-1.5">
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
                <Send className="h-3.5 w-3.5" />
                Add to preview
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={pending || uploading || (!text.trim() && !composedExtras && !attachment)}
                onClick={() => void sendComposed()}
              >
                Send
              </Button>
            </div>
          </div>
        </div>

        {lastError && <p className="mt-1.5 text-sm text-[var(--destructive)]">{lastError}</p>}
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
          onInsert={(ids, meta) => {
            setSelectedBrochures(ids);
            if (meta?.length) {
              setBrochureCatalog((prev) => {
                const map = new Map(prev.map((b) => [b.id, b]));
                for (const b of meta) map.set(b.id, b);
                return Array.from(map.values());
              });
            }
          }}
        />
      ) : null}
      {modal === "quotations" ? (
        <QuotationsModal
          key={`qt-${selectedQuotations.join(",")}`}
          open
          items={quotations}
          initialSelected={selectedQuotations}
          onClose={() => setModal(null)}
          onInsert={(ids, meta) => {
            setSelectedQuotations(ids);
            if (meta?.length) {
              setQuotationCatalog((prev) => {
                const map = new Map(prev.map((q) => [q.id, q]));
                for (const q of meta) map.set(q.id, q);
                return Array.from(map.values());
              });
            }
          }}
        />
      ) : null}

      <LeadDetailsModal
        open={leadOpen}
        onClose={() => setLeadOpen(false)}
        leadId={leadId}
        details={{
          name: customerName || null,
          phone: phoneLabel || waId || null,
          source: leadSource || null,
          budgetMin: budgetMin ?? null,
          budgetMax: budgetMax ?? null,
          propertyTitle: propertyTitle || null,
          propertyLocality: propertyLocality || null,
          assigneeName: assigneeName || null,
          followUpRequired: Boolean(followUpRequired),
          conversationStatus: displayStatus,
        }}
      />
    </div>
  );
}
