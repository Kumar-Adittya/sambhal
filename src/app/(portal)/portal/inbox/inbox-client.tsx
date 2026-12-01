"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/utils";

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

export function InboxClient({
  conversationId,
  messages,
  quickReplies,
  status,
  inboxStatus,
  labels,
  followUpRequired,
}: {
  conversationId: string;
  messages: Message[];
  quickReplies: { id: string; title: string; body: string }[];
  status: string;
  inboxStatus?: string | null;
  labels?: string[] | null;
  followUpRequired?: boolean;
}) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [note, setNote] = useState("");
  const [labelInput, setLabelInput] = useState((labels || []).join(", "));
  const [pending, setPending] = useState(false);
  const [lastError, setLastError] = useState<string | null>(null);

  // Lightweight realtime: poll for new messages every 8s
  useEffect(() => {
    const t = setInterval(() => router.refresh(), 8000);
    return () => clearInterval(t);
  }, [router, conversationId]);

  async function act(
    action: string,
    extra: Record<string, unknown> = {},
  ) {
    setPending(true);
    setLastError(null);
    try {
      const res = await fetch("/api/inbox", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversation_id: conversationId, action, ...extra }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string; delivery_status?: string };
      if (!res.ok || data.ok === false) {
        setLastError(data.error || "Request failed");
      }
      setText("");
      setNote("");
      router.refresh();
    } finally {
      setPending(false);
    }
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

      <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <div className="flex-1">
          <label className="text-xs text-[var(--muted-foreground)]">Labels (comma-separated)</label>
          <input
            value={labelInput}
            onChange={(e) => setLabelInput(e.target.value)}
            className="mt-1 w-full rounded-md border border-[var(--border)] bg-card px-3 py-2 text-sm"
          />
        </div>
        <Button
          size="sm"
          variant="secondary"
          disabled={pending}
          onClick={() =>
            act("labels", {
              labels: labelInput
                .split(",")
                .map((x) => x.trim())
                .filter(Boolean),
            })
          }
        >
          Save labels
        </Button>
      </div>

      <div className="max-h-[420px] space-y-3 overflow-y-auto rounded-lg border border-[var(--border)] bg-[var(--muted)] p-4">
        {messages.length === 0 && (
          <p className="text-sm text-[var(--muted-foreground)]">No messages in this thread.</p>
        )}
        {messages.map((m) => (
          <div
            key={m.id}
            className={`max-w-[85%] rounded-lg px-3 py-2 text-sm ${
              m.direction === "outbound"
                ? "ml-auto bg-[var(--primary)] text-white"
                : m.direction === "note"
                  ? "mx-auto border border-dashed border-[var(--border)] bg-card/80 text-[var(--muted-foreground)]"
                  : "bg-card border border-[var(--border)]"
            }`}
          >
            {m.direction === "note" && (
              <p className="mb-1 text-[10px] uppercase tracking-wide">Internal note</p>
            )}
            <p>{m.body}</p>
            {m.attachment_url && (
              <p className="mt-1 text-[10px] opacity-80">
                Attachment ({m.attachment_type || "file"}): {m.attachment_url}
              </p>
            )}
            <p
              className={`mt-1 text-[10px] ${
                m.direction === "outbound" ? "text-white/70" : "text-[var(--muted-foreground)]"
              }`}
            >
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
              <p className="mt-1 text-[10px] text-red-200">{m.error_message}</p>
            )}
          </div>
        ))}
      </div>

      {quickReplies.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {quickReplies.map((q) => (
            <button
              key={q.id}
              type="button"
              className="rounded-md border border-[var(--border)] bg-card px-2 py-1 text-xs hover:bg-[var(--muted)]"
              onClick={() => setText(q.body)}
            >
              {q.title}
            </button>
          ))}
        </div>
      )}

      {lastError && <p className="text-sm text-red-600">{lastError}</p>}

      <div className="flex flex-col gap-2 sm:flex-row">
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={2}
          placeholder="Type a reply…"
          className="flex-1 rounded-md border border-[var(--border)] bg-card px-3 py-2 text-sm"
        />
        <Button
          disabled={pending || !text.trim()}
          onClick={() => act("reply", { body: text.trim() })}
          className="sm:self-end"
        >
          Send
        </Button>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row">
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          rows={2}
          placeholder="Internal agent note (not sent to customer)…"
          className="flex-1 rounded-md border border-dashed border-[var(--border)] bg-card px-3 py-2 text-sm"
        />
        <Button
          variant="secondary"
          disabled={pending || !note.trim()}
          onClick={() => act("note", { body: note.trim() })}
          className="sm:self-end"
        >
          Add note
        </Button>
      </div>
    </div>
  );
}
