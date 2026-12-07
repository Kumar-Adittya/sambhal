"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  BookOpen,
  Bot,
  Check,
  CheckCheck,
  ChevronLeft,
  Clock,
  IdCard,
  ListPlus,
  RotateCcw,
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
import { formatInr } from "@/lib/utils";
import { bubbleTime, dayKey, dayLabel } from "./inbox-format";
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
  if (s === "pending") return "bg-warning-soft text-warning";
  if (s === "assigned") return "bg-brand-soft text-brand-soft-foreground";
  if (s === "resolved") return "bg-muted text-muted-foreground";
  if (s === "bot" || s === "human") return "bg-brand-soft text-brand-soft-foreground";
  return "bg-success-soft text-success";
}

function deliveryMeta(status: string | null | undefined) {
  if (!status) return null;
  const s = status.toLowerCase();
  if (s === "read")
    return { Icon: CheckCheck, label: "Read", tone: "text-primary", showText: false };
  if (s === "delivered")
    return { Icon: CheckCheck, label: "Delivered", tone: "", showText: false };
  if (s === "sent") return { Icon: Check, label: "Sent", tone: "", showText: false };
  if (s === "failed")
    return { Icon: AlertCircle, label: "Failed", tone: "text-destructive", showText: true };
  if (s === "pending" || s === "queued" || s === "accepted")
    return { Icon: Clock, label: s.charAt(0).toUpperCase() + s.slice(1), tone: "", showText: false };
  if (s === "demo_simulated")
    return { Icon: Clock, label: "Demo (simulated)", tone: "", showText: true };
  return { Icon: Clock, label: status.replace(/_/g, " "), tone: "", showText: true };
}

function ToolCount({ n }: { n: number }) {
  return (
    <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold tabular-nums text-primary-foreground">
      {n}
    </span>
  );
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
  mobileBackHref,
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
  mobileBackHref?: string;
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

  const iconBtn =
    "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50";
  const toolBtn =
    "inline-flex h-7 shrink-0 items-center gap-1.5 rounded-md px-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&_svg]:h-3.5 [&_svg]:w-3.5";
  const toolIdle = "text-muted-foreground hover:bg-muted hover:text-foreground";
  const toolOn = "bg-brand-soft text-brand-soft-foreground";
  const menuItem =
    "flex w-full items-center px-3 py-2 text-left text-[13px] text-foreground transition-colors hover:bg-muted disabled:opacity-50";
  const canSend = Boolean(text.trim() || composedExtras || attachment);

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Conversation header */}
      <div className="flex min-h-16 shrink-0 items-center gap-3 border-b border-border bg-card px-3 py-2.5 md:px-5">
        {mobileBackHref ? (
          <a href={mobileBackHref} aria-label="Back to conversations" className={`${iconBtn} -ml-1 lg:hidden`}>
            <ChevronLeft className="h-4 w-4" />
          </a>
        ) : null}
        <span
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-soft text-[13px] font-semibold text-brand-soft-foreground"
          aria-hidden
        >
          {initials(customerName, waId)}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-2">
            <h2 className="truncate text-[15px] font-semibold leading-5 text-foreground">
              {customerName || waId || "Conversation"}
            </h2>
            <span
              className={`inline-flex h-5 shrink-0 items-center rounded-sm px-1.5 text-[11px] font-medium capitalize ${statusTone(displayStatus)}`}
            >
              {displayStatus}
            </span>
          </div>
          <div className="mt-0.5 flex min-w-0 items-center gap-1.5 text-xs leading-4 text-muted-foreground">
            {phoneLabel ? <span className="shrink-0 tabular-nums">{phoneLabel}</span> : null}
            {phoneLabel ? <span aria-hidden className="shrink-0">·</span> : null}
            <span className="inline-flex min-w-0 shrink-0 items-center gap-1 text-foreground">
              <UserRound className="h-3 w-3 shrink-0 text-muted-foreground" aria-hidden />
              <span className="truncate">{assigneeName || "Unassigned"}</span>
            </span>
            {propertyLine ? (
              <span className="hidden min-w-0 items-center gap-1.5 md:inline-flex" title={propertyLine}>
                <span aria-hidden className="shrink-0">·</span>
                <span className="truncate">{propertyLine}</span>
              </span>
            ) : null}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {status !== "human" ? (
            <button
              type="button"
              disabled={pending}
              onClick={() => act("takeover")}
              title="Take over from bot"
              aria-label="Take over"
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-card px-2 text-[13px] font-medium text-foreground shadow-xs transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 xl:px-2.5"
            >
              <UserRound className="h-3.5 w-3.5" aria-hidden />
              <span className="hidden xl:inline">Take over</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={pending}
              onClick={() => act("release")}
              title="Release to bot"
              aria-label="Release to bot"
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-card px-2 text-[13px] font-medium text-foreground shadow-xs transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 xl:px-2.5"
            >
              <Bot className="h-3.5 w-3.5" aria-hidden />
              <span className="hidden xl:inline">Release to bot</span>
            </button>
          )}
          <select
            value={displayStatus}
            disabled={pending}
            onChange={(e) => act("status", { inbox_status: e.target.value })}
            className="ml-1 hidden h-8 w-[7.25rem] rounded-md border border-input bg-card pl-2.5 pr-7 text-[13px] capitalize text-foreground shadow-xs outline-none focus:border-primary focus:ring-2 focus:ring-[var(--inbox-focus)] disabled:opacity-50 sm:block"
            aria-label="Conversation status"
          >
            {INBOX_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <span className="mx-1 hidden h-5 w-px bg-border xl:block" aria-hidden />
          <button
            type="button"
            disabled={pending}
            title={followUpRequired ? "Clear follow-up" : "Mark follow-up"}
            aria-label={followUpRequired ? "Clear follow-up" : "Mark follow-up"}
            aria-pressed={Boolean(followUpRequired)}
            onClick={() => act("follow_up", { follow_up_required: !followUpRequired })}
            className={`${iconBtn} hidden xl:inline-flex ${followUpRequired ? "bg-hot-soft text-hot hover:bg-hot-soft hover:text-hot" : ""}`}
          >
            <Flag className="h-4 w-4" fill={followUpRequired ? "currentColor" : "none"} />
          </button>
          <button
            type="button"
            disabled={pending}
            title="Mark read"
            aria-label="Mark read"
            onClick={() => act("mark_read")}
            className={`${iconBtn} hidden xl:inline-flex`}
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
            className={`${iconBtn} hidden xl:inline-flex`}
          >
            <IdCard className="h-4 w-4" />
          </button>
          <div className="relative">
            <button
              type="button"
              title="More actions"
              aria-label="More actions"
              aria-expanded={moreOpen}
              onClick={() => setMoreOpen((v) => !v)}
              className={`${iconBtn} ${moreOpen ? "bg-muted text-foreground" : ""}`}
            >
              <MoreVertical className="h-4 w-4" />
            </button>
            {moreOpen ? (
              <div className="absolute right-0 z-20 mt-1 w-56 overflow-hidden rounded-md border border-border bg-popover py-1 shadow-overlay">
                <button
                  type="button"
                  className={menuItem}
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
                    className={menuItem}
                    onClick={() => setMoreOpen(false)}
                  >
                    Open linked lead
                  </a>
                ) : null}
                <div className="my-1 border-t border-border" />
                <div className="px-3 py-1.5">
                  <p className="mb-1 text-[11px] font-medium text-muted-foreground">Assign agent</p>
                  <select
                    disabled={pending}
                    value={assignedToUserId || ""}
                    className="h-8 w-full rounded-md border border-input bg-background px-2 text-[13px] text-foreground outline-none focus:border-primary"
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
                <div className="px-3 py-1.5 sm:hidden">
                  <p className="mb-1 text-[11px] font-medium text-muted-foreground">Status</p>
                  <select
                    value={displayStatus}
                    disabled={pending}
                    onChange={(e) => {
                      void act("status", { inbox_status: e.target.value });
                      setMoreOpen(false);
                    }}
                    className="h-8 w-full rounded-md border border-input bg-background px-2 text-[13px] capitalize text-foreground outline-none focus:border-primary"
                    aria-label="Conversation status"
                  >
                    {INBOX_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="my-1 border-t border-border" />
                <button
                  type="button"
                  className={menuItem}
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
                  className={menuItem}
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
      </div>

      {/* Messages */}
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 md:px-6">
        <div className="mx-auto flex max-w-4xl flex-col">
          {hasMoreMessages ? (
            <div className="mb-3 flex justify-center">
              <button
                type="button"
                disabled={loadingOlder}
                onClick={() => void loadOlderMessages()}
                className="inline-flex h-7 items-center rounded-md border border-border bg-card px-3 text-xs font-medium text-muted-foreground shadow-xs transition-colors hover:bg-muted hover:text-foreground disabled:opacity-60"
              >
                {loadingOlder ? "Loading…" : "Load older messages"}
              </button>
            </div>
          ) : null}
          {messages.length === 0 && (
            <p className="py-12 text-center text-sm text-muted-foreground">No messages in this thread.</p>
          )}
          {messages.map((m, i) => {
            const prev = i > 0 ? messages[i - 1] : null;
            const newDay = !prev || dayKey(prev.created_at) !== dayKey(m.created_at);
            const grouped = Boolean(prev) && !newDay && prev!.direction === m.direction;
            const outbound = m.direction === "outbound";
            const isNote = m.direction === "note";
            const delivery = outbound ? deliveryMeta(m.delivery_status) : null;
            return (
              <div key={m.id}>
                {newDay ? (
                  <div className={`flex items-center gap-3 ${i === 0 ? "mb-3" : "my-4"}`}>
                    <span className="h-px flex-1 bg-border" aria-hidden />
                    <span className="text-[11px] font-medium text-muted-foreground" suppressHydrationWarning>
                      {dayLabel(m.created_at)}
                    </span>
                    <span className="h-px flex-1 bg-border" aria-hidden />
                  </div>
                ) : null}
                <div
                  className={`flex ${newDay ? "" : grouped ? "mt-1" : "mt-3"} ${
                    outbound ? "justify-end" : isNote ? "justify-center" : "justify-start"
                  }`}
                >
                  {isNote ? (
                    <div className="w-full max-w-[34rem] rounded-md border border-dashed border-[var(--inbox-note)] bg-warning-soft px-3 py-2">
                      <div className="flex items-center gap-1.5 text-[11px] font-medium text-warning">
                        <NotebookPen className="h-3 w-3" aria-hidden />
                        <span>Internal note{m.author_name ? ` · ${m.author_name}` : ""}</span>
                        <span className="ml-auto font-normal text-muted-foreground" suppressHydrationWarning>
                          {bubbleTime(m.created_at)}
                        </span>
                      </div>
                      {m.body ? (
                        <p className="mt-1 whitespace-pre-wrap text-[13px] leading-relaxed text-foreground">
                          {m.body}
                        </p>
                      ) : null}
                    </div>
                  ) : (
                    <div
                      className={`min-w-[5.5rem] max-w-[min(80%,34rem)] rounded-lg px-3 py-2 text-sm text-foreground ${
                        outbound
                          ? `bg-brand-soft ${grouped ? "" : "rounded-br-sm"}`
                          : `border border-border bg-card shadow-xs ${grouped ? "" : "rounded-bl-sm"}`
                      }`}
                    >
                      {m.attachment_url && isImageAttachmentType(m.attachment_type) ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={m.attachment_url}
                          alt="Attachment"
                          className="mb-2 max-h-48 w-auto max-w-full rounded-md border border-border object-contain"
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
                          className="mb-2 flex max-w-full items-center gap-2 rounded-md border border-border bg-card px-2.5 py-2 text-xs font-medium text-foreground transition-colors hover:bg-muted"
                        >
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-sm bg-brand-soft text-brand-soft-foreground">
                            <FileText className="h-3.5 w-3.5" aria-hidden />
                          </span>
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
                        <p className="whitespace-pre-wrap break-words leading-relaxed">{m.body}</p>
                      ) : null}
                      <div className="mt-1 flex items-center justify-end gap-1.5 text-[11px] leading-4 text-muted-foreground">
                        {m.is_automated ? (
                          <span className="inline-flex items-center gap-1">
                            <Bot className="h-3 w-3" aria-hidden />
                            Bot
                          </span>
                        ) : null}
                        {m.is_automated ? <span aria-hidden>·</span> : null}
                        <time dateTime={m.created_at} suppressHydrationWarning>
                          {bubbleTime(m.created_at)}
                        </time>
                        {delivery ? (
                          <span
                            className={`inline-flex items-center gap-0.5 ${delivery.tone}`}
                            title={delivery.label}
                          >
                            <delivery.Icon className="h-3.5 w-3.5" aria-hidden />
                            {delivery.showText ? (
                              <span>{delivery.label}</span>
                            ) : (
                              <span className="sr-only">{delivery.label}</span>
                            )}
                          </span>
                        ) : !outbound && m.delivery_status ? (
                          <span className="sr-only">{m.delivery_status}</span>
                        ) : null}
                      </div>
                      {m.delivery_status === "failed" && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="mt-2 h-7 px-2.5 text-xs"
                          disabled={pending}
                          onClick={() => act("retry", { message_id: m.id })}
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Retry send
                        </Button>
                      )}
                      {m.error_message && (
                        <p className="mt-1 text-[11px] text-destructive">{m.error_message}</p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Composer */}
      <div className="shrink-0 px-3 pb-3 pt-1 md:px-6 md:pb-4">
        <div className="mx-auto max-w-4xl">
          {lastError && (
            <div
              role="alert"
              className="mb-2 flex items-start gap-2 rounded-md bg-destructive-soft px-3 py-2 text-xs text-destructive"
            >
              <AlertCircle className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden />
              <span>{lastError}</span>
            </div>
          )}
          <div className="overflow-hidden rounded-lg border border-border bg-card shadow-xs transition-[border-color,box-shadow] focus-within:border-primary focus-within:ring-2 focus-within:ring-[var(--inbox-focus)]">
            <div className="flex items-center gap-1 overflow-x-auto border-b border-border px-2 py-1.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              <button
                type="button"
                onClick={() => setModal("templates")}
                className={`${toolBtn} ${selectedTemplates.length ? toolOn : toolIdle}`}
              >
                <MessageCircle />
                Templates
                {selectedTemplates.length > 0 ? <ToolCount n={selectedTemplates.length} /> : null}
              </button>
              <button
                type="button"
                onClick={() => setModal("brochures")}
                className={`${toolBtn} ${selectedBrochures.length ? toolOn : toolIdle}`}
              >
                <BookOpen />
                Brochures
                {selectedBrochures.length > 0 ? <ToolCount n={selectedBrochures.length} /> : null}
              </button>
              <button
                type="button"
                onClick={() => setModal("quotations")}
                className={`${toolBtn} ${selectedQuotations.length ? toolOn : toolIdle}`}
              >
                <FileText />
                Quotes
                {selectedQuotations.length > 0 ? <ToolCount n={selectedQuotations.length} /> : null}
              </button>
              <span className="mx-1 h-4 w-px shrink-0 bg-border" aria-hidden />
              <button
                type="button"
                onClick={() => setNoteOpen((v) => !v)}
                aria-pressed={noteOpen}
                className={`${toolBtn} ${
                  noteOpen || note.trim() ? "bg-warning-soft text-warning" : toolIdle
                }`}
              >
                <NotebookPen />
                Internal note
              </button>
            </div>

            {noteOpen ? (
              <div className="flex items-center gap-2 border-b border-border bg-warning-soft py-1.5 pl-3 pr-2">
                <NotebookPen className="h-3.5 w-3.5 shrink-0 text-warning" aria-hidden />
                <input
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Internal note (team only)…"
                  aria-label="Internal note"
                  className="h-8 min-w-0 flex-1 bg-transparent text-[13px] text-foreground outline-none placeholder:text-muted-foreground"
                />
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 px-2.5 text-xs"
                  disabled={pending || !note.trim()}
                  onClick={() => act("note", { body: note.trim() })}
                >
                  Add note
                </Button>
              </div>
            ) : null}

            {composedExtras ? (
              <div className="border-b border-border bg-muted px-3 py-2">
                <div className="mb-1 flex items-center justify-between gap-2">
                  <p className="text-xs font-medium text-foreground">
                    Draft preview · {draftCount} selected
                  </p>
                  <button
                    type="button"
                    className="text-xs font-medium text-primary underline-offset-2 hover:underline"
                    onClick={() => {
                      setSelectedTemplates([]);
                      setSelectedBrochures([]);
                      setSelectedQuotations([]);
                    }}
                  >
                    Clear
                  </button>
                </div>
                <pre className="max-h-16 overflow-y-auto whitespace-pre-wrap font-sans text-xs leading-relaxed text-muted-foreground">
                  {composedExtras}
                </pre>
              </div>
            ) : null}

            {attachment ? (
              <div className="flex items-center gap-2.5 border-b border-border px-3 py-2">
                {isImageAttachmentType(attachment.type) ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={attachment.url}
                    alt=""
                    className="h-9 w-9 shrink-0 rounded-sm border border-border object-cover"
                  />
                ) : (
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-sm bg-brand-soft text-brand-soft-foreground">
                    <FileText className="h-4 w-4" aria-hidden />
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-medium text-foreground">{attachment.name}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {(attachment.size / 1024).toFixed(0)} KB · ready to send
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Remove attachment"
                  className={iconBtn}
                  onClick={() => setAttachment(null)}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : null}

            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={3}
              placeholder="Write a reply…"
              aria-label="Reply message"
              className="block max-h-48 min-h-[76px] w-full resize-none border-0 bg-transparent px-3 py-2.5 text-sm leading-relaxed text-foreground outline-none placeholder:text-muted-foreground"
            />

            <div className="flex items-center justify-between gap-2 px-2 pb-2">
              <div className="flex min-w-0 items-center gap-2">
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
                  className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2 text-[13px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50"
                >
                  <Paperclip className="h-4 w-4" aria-hidden />
                  {uploading ? "Uploading…" : "Attach"}
                </button>
                <span className="hidden truncate text-xs text-muted-foreground sm:inline">
                  PDF or images
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!composedExtras}
                  onClick={() => {
                    if (!composedExtras) return;
                    mergeIntoDraft(composedExtras);
                    setSelectedTemplates([]);
                    setSelectedBrochures([]);
                    setSelectedQuotations([]);
                  }}
                >
                  <ListPlus />
                  <span className="hidden sm:inline">Add to preview</span>
                  <span className="sm:hidden">Preview</span>
                </Button>
                <Button
                  size="sm"
                  disabled={pending || uploading || !canSend}
                  onClick={() => void sendComposed()}
                  className="min-w-[5.5rem]"
                >
                  <Send />
                  Send
                </Button>
              </div>
            </div>
          </div>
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
