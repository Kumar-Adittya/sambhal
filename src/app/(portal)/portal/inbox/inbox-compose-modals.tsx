"use client";

import { useEffect, useMemo, useState } from "react";
import { Building2, ChevronRight, FileText, MessageCircle, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatDate, formatInr } from "@/lib/utils";

export type QuickReply = {
  id: string;
  title: string;
  body: string;
  category?: string;
  source?: string;
  status?: string;
  language?: string | null;
  variables?: unknown;
  inbox_sendable?: boolean;
  inbox_send_error?: string | null;
  template_kind?: string | null;
};
export type BrochureOption = {
  id: string;
  public_token: string;
  listing_title: string | null;
  locality?: string | null;
  city?: string | null;
  property_type?: string | null;
  area?: number | null;
  price?: number | null;
  generated_at?: string | null;
  bhk?: number | null;
  availability?: string | null;
  project_name?: string | null;
  brand_name?: string | null;
  property_code?: string | null;
};
export type QuotationOption = {
  id: string;
  quotation_number: string;
  total: number;
  listing_title: string | null;
  locality?: string | null;
  status?: string | null;
  created_at?: string | null;
  customer_name?: string | null;
  project_name?: string | null;
  view_token?: string | null;
  pdf_url?: string | null;
};

function templateCategory(title: string) {
  const t = title.toLowerCase();
  if (t.includes("brochure") || t.includes("quotation") || t.includes("share")) return "Sharing";
  if (t.includes("visit") || t.includes("follow")) return "Follow-up";
  if (t.includes("budget") || t.includes("qualify") || t.includes("payment")) {
    return "Getting to know you";
  }
  return "General";
}

function ModalShell({
  open,
  title,
  subtitle,
  icon,
  onClose,
  children,
  footer,
}: {
  open: boolean;
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  onClose: () => void;
  children: React.ReactNode;
  footer: React.ReactNode;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        className="flex max-h-[86vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--card)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[var(--border)] px-5 py-4">
          <div className="flex min-w-0 items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[var(--brand-soft)] text-[var(--primary)]">
              {icon}
            </div>
            <div className="min-w-0">
              <h2 className="text-lg font-semibold text-[var(--foreground)]">{title}</h2>
              <p className="text-sm text-[var(--muted-foreground)]">{subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-[var(--muted-foreground)] hover:bg-[var(--muted)]"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">{children}</div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] px-5 py-3">
          {footer}
        </div>
      </div>
    </div>
  );
}

export function TemplatesModal({
  open,
  items,
  initialSelected,
  onClose,
  onInsert,
}: {
  open: boolean;
  items: QuickReply[];
  initialSelected: string[];
  onClose: () => void;
  onInsert: (ids: string[]) => void;
}) {
  const [q, setQ] = useState("");
  const [selected, setSelected] = useState<string[]>(initialSelected);
  const [previewId, setPreviewId] = useState<string | null>(items[0]?.id ?? null);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return items;
    return items.filter(
      (i) =>
        i.title.toLowerCase().includes(needle) ||
        i.body.toLowerCase().includes(needle) ||
        (i.category || templateCategory(i.title)).toLowerCase().includes(needle),
    );
  }, [items, q]);

  const preview = items.find((i) => i.id === previewId) || filtered[0] || null;

  return (
    <ModalShell
      open={open}
      title="WhatsApp & quick reply templates"
      subtitle="Preview and select one or more replies to add to the draft."
      icon={<MessageCircle className="h-5 w-5" />}
      onClose={onClose}
      footer={
        <>
          <p className="text-sm text-[var(--muted-foreground)]">{selected.length} selected</p>
          <div className="flex gap-2">
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button
              disabled={selected.length === 0}
              onClick={() => {
                onInsert(selected);
                onClose();
              }}
            >
              Insert into draft
            </Button>
          </div>
        </>
      }
    >
      <div className="border-b border-[var(--border)] px-5 py-3">
        <label className="relative block">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted-foreground)]" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search templates…"
            className="w-full rounded-md border border-[var(--border)] bg-[var(--background)] py-2 pl-9 pr-3 text-sm outline-none focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--ring)]/30"
          />
        </label>
      </div>
      <div className="grid min-h-0 flex-1 md:grid-cols-[260px_1fr]" style={{ maxHeight: "52vh" }}>
        <div className="overflow-y-auto border-b border-[var(--border)] md:border-b-0 md:border-r">
          {filtered.map((item) => {
            const on = selected.includes(item.id);
            const active = preview?.id === item.id;
            const category = item.category || templateCategory(item.title);
            return (
              <button
                key={item.id}
                type="button"
                className={`flex w-full items-center gap-2 border-b border-[var(--border)] px-3 py-3 text-left ${
                  active ? "bg-[var(--brand-soft)]" : "hover:bg-[var(--muted)]"
                }`}
                onClick={() => setPreviewId(item.id)}
              >
                <input
                  type="checkbox"
                  className="mt-0.5 accent-[var(--primary)]"
                  checked={on}
                  onChange={(e) => {
                    e.stopPropagation();
                    setSelected((prev) =>
                      on ? prev.filter((id) => id !== item.id) : [...prev, item.id],
                    );
                    setPreviewId(item.id);
                  }}
                  onClick={(e) => e.stopPropagation()}
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-[var(--foreground)]">
                    {item.title}
                  </span>
                  <span className="block text-xs text-[var(--muted-foreground)]">
                    {category}
                    {item.source === "wa_template" && item.inbox_sendable === false
                      ? " · needs media (not sendable from inbox)"
                      : ""}
                  </span>
                </span>
                {active ? (
                  <ChevronRight className="h-4 w-4 shrink-0 text-[var(--primary)]" />
                ) : null}
              </button>
            );
          })}
          {filtered.length === 0 && (
            <p className="p-4 text-sm text-[var(--muted-foreground)]">No templates match.</p>
          )}
        </div>
        <div className="overflow-y-auto bg-[var(--muted)]/40 p-5">
          {preview ? (
            <div className="space-y-3">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
                Preview
              </p>
              <div>
                <p className="font-medium text-[var(--foreground)]">{preview.title}</p>
                <p className="mt-0.5 inline-flex rounded-full bg-[var(--muted)] px-2 py-0.5 text-xs text-[var(--muted-foreground)]">
                  {preview.category || templateCategory(preview.title)}
                </p>
              </div>
              <div className="rounded-lg border border-[var(--border)] bg-[var(--card)] p-4 text-sm leading-relaxed text-[var(--foreground)] whitespace-pre-wrap">
                {preview.body}
              </div>
              {preview.source === "wa_template" && preview.inbox_sendable === false ? (
                <p className="text-xs text-[var(--destructive)]">
                  {preview.inbox_send_error ||
                    "This Meta template needs carousel/media and cannot be sent from inbox. Use hello_world, plain text, or free-form reply inside the 24h window."}
                </p>
              ) : null}
            </div>
          ) : (
            <p className="text-sm text-[var(--muted-foreground)]">Select a template to preview.</p>
          )}
        </div>
      </div>
    </ModalShell>
  );
}

export function BrochuresModal({
  open,
  items,
  initialSelected,
  onClose,
  onInsert,
}: {
  open: boolean;
  items: BrochureOption[];
  initialSelected: string[];
  onClose: () => void;
  onInsert: (ids: string[], meta?: BrochureOption[]) => void;
}) {
  const [q, setQ] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [selected, setSelected] = useState<string[]>(initialSelected);
  const [rows, setRows] = useState<BrochureOption[]>(items);
  const [total, setTotal] = useState(items.length);
  const [offset, setOffset] = useState(0);
  const [nextOffset, setNextOffset] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [selectedMeta, setSelectedMeta] = useState<Record<string, BrochureOption>>(() =>
    Object.fromEntries(items.filter((i) => initialSelected.includes(i.id)).map((i) => [i.id, i])),
  );

  useEffect(() => {
    setSelected(initialSelected);
  }, [initialSelected]);

  useEffect(() => {
    if (!open) return;
    const handle = setTimeout(() => {
      void (async () => {
        setLoading(true);
        try {
          const params = new URLSearchParams({ limit: "20", offset: "0" });
          if (q.trim()) params.set("q", q.trim());
          if (typeFilter !== "all") params.set("property_type", typeFilter);
          const res = await fetch(`/api/inbox/brochures?${params}`);
          const data = (await res.json()) as {
            brochures?: BrochureOption[];
            total?: number;
            next_offset?: number | null;
          };
          if (res.ok) {
            setRows(data.brochures || []);
            setTotal(data.total ?? 0);
            setOffset(0);
            setNextOffset(data.next_offset ?? null);
          }
        } finally {
          setLoading(false);
        }
      })();
    }, 300);
    return () => clearTimeout(handle);
  }, [open, q, typeFilter]);

  const propertyTypes = useMemo(() => {
    const set = new Set(
      [...items, ...rows].map((i) => i.property_type).filter((v): v is string => Boolean(v)),
    );
    return Array.from(set).sort();
  }, [items, rows]);

  async function loadMore() {
    if (nextOffset == null || loading) return;
    setLoading(true);
    try {
      const params = new URLSearchParams({ limit: "20", offset: String(nextOffset) });
      if (q.trim()) params.set("q", q.trim());
      if (typeFilter !== "all") params.set("property_type", typeFilter);
      const res = await fetch(`/api/inbox/brochures?${params}`);
      const data = (await res.json()) as {
        brochures?: BrochureOption[];
        next_offset?: number | null;
        total?: number;
      };
      if (res.ok) {
        setRows((prev) => {
          const seen = new Set(prev.map((r) => r.id));
          return [...prev, ...(data.brochures || []).filter((r) => !seen.has(r.id))];
        });
        setNextOffset(data.next_offset ?? null);
        setOffset(nextOffset);
        if (typeof data.total === "number") setTotal(data.total);
      }
    } finally {
      setLoading(false);
    }
  }

  function toggle(id: string, item: BrochureOption) {
    setSelected((prev) => {
      const on = prev.includes(id);
      if (on) {
        setSelectedMeta((m) => {
          const next = { ...m };
          delete next[id];
          return next;
        });
        return prev.filter((x) => x !== id);
      }
      setSelectedMeta((m) => ({ ...m, [id]: item }));
      return [...prev, id];
    });
  }

  return (
    <ModalShell
      open={open}
      title="Select brochures"
      subtitle="Search the property library and add selections to this draft."
      icon={<Building2 className="h-5 w-5" />}
      onClose={onClose}
      footer={
        <>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              disabled={rows.length === 0}
              onClick={() => {
                if (
                  !window.confirm(
                    `Select all ${rows.length} visible brochure(s) on this page?`,
                  )
                ) {
                  return;
                }
                setSelected((prev) => {
                  const next = new Set(prev);
                  for (const r of rows) next.add(r.id);
                  return Array.from(next);
                });
                setSelectedMeta((m) => {
                  const next = { ...m };
                  for (const r of rows) next[r.id] = r;
                  return next;
                });
              }}
            >
              Select visible
            </Button>
            <Button variant="outline" disabled={selected.length === 0} onClick={() => {
              setSelected([]);
              setSelectedMeta({});
            }}>
              Clear
            </Button>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button
              disabled={selected.length === 0}
              onClick={() => {
                onInsert(
                  selected,
                  selected.map((id) => selectedMeta[id]).filter(Boolean) as BrochureOption[],
                );
                onClose();
              }}
            >
              Add to draft
            </Button>
          </div>
        </>
      }
    >
      <div className="space-y-3 px-5 py-3">
        <div className="flex flex-col gap-2 sm:flex-row">
          <label className="relative block min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted-foreground)]" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search property, area, price…"
              className="w-full rounded-md border border-[var(--border)] bg-[var(--background)] py-2 pl-9 pr-3 text-sm outline-none focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--ring)]/30"
            />
          </label>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="rounded-md border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm outline-none focus:border-[var(--primary)]"
          >
            <option value="all">All property types</option>
            {propertyTypes.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>
        <p className="text-xs text-[var(--muted-foreground)]">
          {loading ? "Searching…" : `${total} brochures found`} · {selected.length} selected
          {offset > 0 ? ` · page offset ${offset}` : ""}
        </p>
      </div>
      <div className="max-h-[48vh] overflow-y-auto border-t border-[var(--border)]">
        {rows.map((b, idx) => {
          const on = selected.includes(b.id);
          const place = [b.locality, b.city].filter(Boolean).join(", ") || "—";
          const meta = [
            place,
            b.property_type,
            b.bhk != null ? `${b.bhk} BHK` : null,
            b.area ? `${Number(b.area).toLocaleString("en-IN")} sq ft` : null,
            b.project_name,
            "PDF brochure",
          ]
            .filter(Boolean)
            .join(" · ");
          return (
            <label
              key={b.id}
              className={`flex cursor-pointer items-start gap-3 border-b border-[var(--border)] px-5 py-3 ${
                on ? "bg-[var(--brand-soft)]" : "hover:bg-[var(--muted)]"
              }`}
            >
              <input
                type="checkbox"
                className="mt-1 accent-[var(--primary)]"
                checked={on}
                onChange={() => toggle(b.id, b)}
              />
              <div
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${
                  idx % 2 === 0
                    ? "bg-[var(--brand-soft)] text-[var(--primary)]"
                    : "bg-[var(--success-soft)] text-[var(--success)]"
                }`}
              >
                <Building2 className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-[var(--foreground)]">
                  {b.listing_title || "Brochure"}
                </p>
                <p className="truncate text-xs text-[var(--muted-foreground)]">{meta}</p>
                {b.generated_at && (
                  <p className="mt-0.5 text-[10px] text-[var(--muted-foreground)]">
                    Updated {formatDate(b.generated_at)}
                  </p>
                )}
              </div>
              <div className="shrink-0 text-right">
                <p className="text-sm font-semibold text-[var(--foreground)]">
                  {b.price != null ? `From ${formatInr(Number(b.price))}` : "PDF brochure"}
                </p>
                <p className="text-[10px] text-[var(--muted-foreground)]">PDF brochure</p>
              </div>
            </label>
          );
        })}
        {rows.length === 0 && !loading && (
          <p className="p-6 text-center text-sm text-[var(--muted-foreground)]">No brochures found.</p>
        )}
        {nextOffset != null ? (
          <div className="p-3">
            <Button variant="outline" className="w-full" disabled={loading} onClick={() => void loadMore()}>
              {loading ? "Loading…" : "Load more"}
            </Button>
          </div>
        ) : null}
      </div>
    </ModalShell>
  );
}

export function QuotationsModal({
  open,
  items,
  initialSelected,
  onClose,
  onInsert,
}: {
  open: boolean;
  items: QuotationOption[];
  initialSelected: string[];
  onClose: () => void;
  onInsert: (ids: string[], meta?: QuotationOption[]) => void;
}) {
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [selected, setSelected] = useState<string[]>(initialSelected);
  const [rows, setRows] = useState<QuotationOption[]>(items);
  const [total, setTotal] = useState(items.length);
  const [nextOffset, setNextOffset] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [selectedMeta, setSelectedMeta] = useState<Record<string, QuotationOption>>(() =>
    Object.fromEntries(items.filter((i) => initialSelected.includes(i.id)).map((i) => [i.id, i])),
  );

  useEffect(() => {
    setSelected(initialSelected);
  }, [initialSelected]);

  useEffect(() => {
    if (!open) return;
    const handle = setTimeout(() => {
      void (async () => {
        setLoading(true);
        try {
          const params = new URLSearchParams({ limit: "20", offset: "0" });
          if (q.trim()) params.set("q", q.trim());
          if (statusFilter === "sent") params.set("status", "sent");
          else if (statusFilter === "draft") params.set("status", "draft");
          else if (statusFilter === "accepted") params.set("status", "accepted");
          else if (statusFilter === "rejected") params.set("status", "rejected");
          else if (statusFilter === "expired") params.set("status", "expired");
          const res = await fetch(`/api/inbox/quotations?${params}`);
          const data = (await res.json()) as {
            quotations?: QuotationOption[];
            total?: number;
            next_offset?: number | null;
          };
          if (res.ok) {
            setRows(data.quotations || []);
            setTotal(data.total ?? 0);
            setNextOffset(data.next_offset ?? null);
          }
        } finally {
          setLoading(false);
        }
      })();
    }, 300);
    return () => clearTimeout(handle);
  }, [open, q, statusFilter]);

  async function loadMore() {
    if (nextOffset == null || loading) return;
    setLoading(true);
    try {
      const params = new URLSearchParams({ limit: "20", offset: String(nextOffset) });
      if (q.trim()) params.set("q", q.trim());
      if (statusFilter !== "all" && statusFilter !== "ready") params.set("status", statusFilter);
      const res = await fetch(`/api/inbox/quotations?${params}`);
      const data = (await res.json()) as {
        quotations?: QuotationOption[];
        next_offset?: number | null;
        total?: number;
      };
      if (res.ok) {
        setRows((prev) => {
          const seen = new Set(prev.map((r) => r.id));
          return [...prev, ...(data.quotations || []).filter((r) => !seen.has(r.id))];
        });
        setNextOffset(data.next_offset ?? null);
        if (typeof data.total === "number") setTotal(data.total);
      }
    } finally {
      setLoading(false);
    }
  }

  function toggle(id: string, item: QuotationOption) {
    setSelected((prev) => {
      const on = prev.includes(id);
      if (on) {
        setSelectedMeta((m) => {
          const next = { ...m };
          delete next[id];
          return next;
        });
        return prev.filter((x) => x !== id);
      }
      setSelectedMeta((m) => ({ ...m, [id]: item }));
      return [...prev, id];
    });
  }

  return (
    <ModalShell
      open={open}
      title="Select quotations"
      subtitle="Choose one or more property quotations to add to your draft."
      icon={<FileText className="h-5 w-5" />}
      onClose={onClose}
      footer={
        <>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              disabled={rows.length === 0}
              onClick={() => {
                if (!window.confirm(`Select all ${rows.length} visible quotation(s)?`)) return;
                setSelected((prev) => {
                  const next = new Set(prev);
                  for (const r of rows) next.add(r.id);
                  return Array.from(next);
                });
                setSelectedMeta((m) => {
                  const next = { ...m };
                  for (const r of rows) next[r.id] = r;
                  return next;
                });
              }}
            >
              Select visible
            </Button>
            <Button
              variant="outline"
              disabled={selected.length === 0}
              onClick={() => {
                setSelected([]);
                setSelectedMeta({});
              }}
            >
              Clear
            </Button>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button
              disabled={selected.length === 0}
              onClick={() => {
                onInsert(
                  selected,
                  selected.map((id) => selectedMeta[id]).filter(Boolean) as QuotationOption[],
                );
                onClose();
              }}
            >
              Add to draft
            </Button>
          </div>
        </>
      }
    >
      <div className="space-y-3 px-5 py-3">
        <div className="flex flex-col gap-2 sm:flex-row">
          <label className="relative block min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted-foreground)]" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search quotation, property, amount…"
              className="w-full rounded-md border border-[var(--border)] bg-[var(--background)] py-2 pl-9 pr-3 text-sm outline-none focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--ring)]/30"
            />
          </label>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-md border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm outline-none focus:border-[var(--primary)]"
          >
            <option value="all">All quotations</option>
            <option value="draft">Draft</option>
            <option value="sent">Sent</option>
            <option value="accepted">Accepted</option>
            <option value="rejected">Rejected</option>
            <option value="expired">Expired</option>
          </select>
        </div>
        <p className="text-xs text-[var(--muted-foreground)]">
          {loading ? "Searching…" : `${total} quotations`} · {selected.length} selected
        </p>
      </div>
      <div className="max-h-[48vh] overflow-y-auto border-t border-[var(--border)] bg-[var(--muted)]/20">
        {rows.map((item) => {
          const on = selected.includes(item.id);
          return (
            <label
              key={item.id}
              className={`flex cursor-pointer items-start gap-3 border-b border-[var(--border)] px-5 py-3 ${
                on ? "bg-[var(--brand-soft)]" : "bg-[var(--card)] hover:bg-[var(--muted)]"
              }`}
            >
              <input
                type="checkbox"
                className="mt-1 accent-[var(--primary)]"
                checked={on}
                onChange={() => toggle(item.id, item)}
              />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="truncate text-sm font-medium text-[var(--foreground)]">
                    {item.listing_title || "Quotation"}
                  </p>
                  <span className="rounded-full bg-[var(--muted)] px-2 py-0.5 text-[10px] text-[var(--muted-foreground)]">
                    {item.quotation_number}
                  </span>
                </div>
                <p className="text-xs text-[var(--muted-foreground)]">
                  {[
                    item.customer_name,
                    item.locality,
                    item.created_at ? formatDate(item.created_at) : null,
                  ]
                    .filter(Boolean)
                    .join(" · ") || "Ready to share"}
                </p>
                <p className="mt-1 text-[10px] uppercase tracking-wide text-[var(--muted-foreground)]">
                  {item.status || "draft"}
                </p>
              </div>
              <div className="shrink-0 text-right">
                <p className="text-sm font-semibold text-[var(--foreground)]">
                  {formatInr(Number(item.total))}
                </p>
                {item.pdf_url || item.view_token ? (
                  <a
                    href={item.pdf_url || `/api/quotations/${item.id}/export?format=pdf`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[10px] text-[var(--primary)] hover:underline"
                    onClick={(e) => e.stopPropagation()}
                  >
                    Preview PDF
                  </a>
                ) : null}
              </div>
            </label>
          );
        })}
        {rows.length === 0 && !loading && (
          <p className="p-6 text-center text-sm text-[var(--muted-foreground)]">No quotations found.</p>
        )}
        {nextOffset != null ? (
          <div className="p-3">
            <Button variant="outline" className="w-full" disabled={loading} onClick={() => void loadMore()}>
              {loading ? "Loading…" : "Load more"}
            </Button>
          </div>
        ) : null}
      </div>
    </ModalShell>
  );
}
