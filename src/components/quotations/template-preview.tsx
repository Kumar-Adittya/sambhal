"use client";

import { Eye } from "lucide-react";
import { useEffect } from "react";
import { createPortal } from "react-dom";
import {
  getQuotationTemplate,
  QUOTATION_FIELD_LABELS,
  type QuotationTemplateId,
} from "@/lib/quotation";
import { formatInr } from "@/lib/utils";

const SAMPLE = {
  number: "Q-2026-0042",
  property: "3 BHK Sea-facing · Bandra West",
  recipient: "Priya Sharma",
  price: 18500000,
  total: 19240000,
  token: 200000,
  booking: 1000000,
};

export function QuotationTemplateMiniPreview({ templateId }: { templateId: string }) {
  const template = getQuotationTemplate(templateId);
  const { theme } = template;
  return (
    <div
      className="relative h-20 overflow-hidden rounded-md border border-black/5"
      style={{ background: theme.paper }}
      aria-hidden
    >
      <div className="absolute inset-x-0 top-0 h-1.5" style={{ background: theme.accent }} />
      <div className="space-y-1 p-2 pt-3">
        <div
          className="h-2 w-2/3 rounded-sm"
          style={{ background: theme.accent, opacity: 0.85 }}
        />
        <div className="h-1.5 w-1/2 rounded-sm" style={{ background: theme.accentSoft }} />
        <div className="mt-2 grid grid-cols-3 gap-1">
          <div className="h-4 rounded-sm" style={{ background: theme.accentSoft }} />
          <div className="h-4 rounded-sm" style={{ background: theme.accentSoft }} />
          <div className="h-4 rounded-sm" style={{ background: theme.accent }} />
        </div>
      </div>
      <div
        className="absolute bottom-1 right-1 rounded px-1.5 py-0.5 text-[9px] font-medium uppercase tracking-wide text-white"
        style={{ background: theme.accent }}
      >
        {theme.layout}
      </div>
    </div>
  );
}

export function QuotationTemplatePreviewSheet({ templateId }: { templateId: string }) {
  const template = getQuotationTemplate(templateId);
  const { theme } = template;
  const moneyPreview = template.fields
    .filter((f) =>
      [
        "property_price",
        "negotiated_price",
        "token_amount",
        "booking_amount",
        "brokerage",
        "taxes",
        "discount",
      ].includes(f),
    )
    .slice(0, 6);

  return (
    <div
      className="overflow-hidden rounded-xl border shadow-lg"
      style={{ background: theme.paper, color: theme.ink, borderColor: theme.accentSoft }}
    >
      <div className="px-5 py-4" style={{ background: theme.accent, color: "#fff" }}>
        <p className="text-xs uppercase tracking-[0.18em] opacity-80">Sambhaal quotation</p>
        <h3 className="mt-1 text-2xl" style={{ fontFamily: theme.headingFont }}>
          {template.name}
        </h3>
        <p className="mt-1 text-sm opacity-90">{theme.mood}</p>
      </div>
      <div className="space-y-4 p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-wide opacity-60">Prepared for</p>
            <p className="text-lg font-medium">{SAMPLE.recipient}</p>
            <p className="text-sm opacity-70">{SAMPLE.property}</p>
          </div>
          <div className="text-right">
            <p className="font-mono text-xs opacity-60">{SAMPLE.number}</p>
            <p className="text-xl font-semibold" style={{ color: theme.accent }}>
              {formatInr(SAMPLE.total)}
            </p>
          </div>
        </div>

        {theme.layout === "invite" && (
          <div
            className="rounded-lg px-3 py-2 text-sm"
            style={{ background: theme.accentSoft, color: theme.accent }}
          >
            Site visit invite included — reply with your preferred slot.
          </div>
        )}

        {theme.layout === "offer" && (
          <div className="grid grid-cols-2 gap-2 text-sm">
            <div className="rounded-lg p-3" style={{ background: theme.accentSoft }}>
              <p className="text-xs opacity-60">Token</p>
              <p className="font-semibold">{formatInr(SAMPLE.token)}</p>
            </div>
            <div className="rounded-lg p-3" style={{ background: theme.accentSoft }}>
              <p className="text-xs opacity-60">Booking</p>
              <p className="font-semibold">{formatInr(SAMPLE.booking)}</p>
            </div>
          </div>
        )}

        <div className="overflow-hidden rounded-lg border" style={{ borderColor: theme.accentSoft }}>
          <div
            className="grid grid-cols-2 px-3 py-2 text-xs font-semibold uppercase tracking-wide"
            style={{ background: theme.accentSoft }}
          >
            <span>Particulars</span>
            <span className="text-right">Amount</span>
          </div>
          {moneyPreview.map((key, i) => (
            <div
              key={key}
              className="grid grid-cols-2 border-t px-3 py-2 text-sm"
              style={{ borderColor: theme.accentSoft }}
            >
              <span>{QUOTATION_FIELD_LABELS[key]}</span>
              <span className="text-right tabular-nums">
                {formatInr(SAMPLE.price - i * 120000)}
              </span>
            </div>
          ))}
          <div
            className="grid grid-cols-2 border-t px-3 py-2 text-sm font-semibold"
            style={{ borderColor: theme.accent, background: theme.accentSoft }}
          >
            <span>Total</span>
            <span className="text-right">{formatInr(SAMPLE.total)}</span>
          </div>
        </div>

        <p className="text-xs leading-relaxed opacity-70">{template.defaultTerms}</p>
      </div>
    </div>
  );
}

export function QuotationTemplatePreviewButton({
  templateId,
  onPreview,
}: {
  templateId: string;
  onPreview: (id: QuotationTemplateId | string) => void;
}) {
  return (
    <button
      type="button"
      aria-label="Preview template style"
      title="Preview style & theme"
      onClick={(e) => {
        e.stopPropagation();
        onPreview(templateId);
      }}
      className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[var(--border)] bg-white/90 text-[var(--foreground)] shadow-sm hover:bg-[var(--brand-soft)] hover:text-[var(--primary)]"
    >
      <Eye className="h-4 w-4" />
    </button>
  );
}

export function QuotationTemplatePreviewModal({
  templateId,
  onClose,
  onUse,
}: {
  templateId: string;
  onClose: () => void;
  onUse: () => void;
}) {
  const template = getQuotationTemplate(templateId);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  if (typeof document === "undefined") return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/45 p-4"
      style={{ top: 0, left: 0, right: 0, bottom: 0 }}
      role="dialog"
      aria-modal="true"
      aria-label={`${template.name} preview`}
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-[var(--card)] p-4 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-start justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-wide text-[var(--muted-foreground)]">Template preview</p>
            <h2 className="font-display text-xl text-[var(--primary)]">{template.name}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md px-2 py-1 text-sm text-[var(--muted-foreground)] hover:bg-[var(--muted)]"
          >
            Close
          </button>
        </div>
        <QuotationTemplatePreviewSheet templateId={templateId} />
        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-[var(--border)] px-4 py-2 text-sm"
          >
            Keep browsing
          </button>
          <button
            type="button"
            onClick={onUse}
            className="rounded-md bg-[var(--primary)] px-4 py-2 text-sm text-white"
          >
            Use this template
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
