"use client";

import { Eye } from "lucide-react";
import { useEffect } from "react";
import { createPortal } from "react-dom";

export const MICROSITE_TEMPLATE_THEMES = [
  {
    id: "luxury",
    name: "Luxury Real Estate",
    blurb: "Photography-first premium presentation",
    accent: "#6B4F2A",
    soft: "#F4EBDD",
    mood: "Full-bleed hero, serif headlines, sparse inventory grid",
  },
  {
    id: "marketplace",
    name: "Modern Marketplace",
    blurb: "Search-first filters and grid cards",
    accent: "#1F4E79",
    soft: "#E8F1F8",
    mood: "Search bar up front, filter chips, dense listing cards",
  },
  {
    id: "professional",
    name: "Professional Dealer",
    blurb: "Local expertise and business focus",
    accent: "#0F3D2E",
    soft: "#E7F0EB",
    mood: "Trust-first header, about strip, structured property list",
  },
] as const;

export function MicrositeTemplateMiniPreview({ templateId }: { templateId: string }) {
  const theme =
    MICROSITE_TEMPLATE_THEMES.find((t) => t.id === templateId) || MICROSITE_TEMPLATE_THEMES[0];

  if (templateId === "marketplace") {
    return (
      <div className="h-20 overflow-hidden rounded-md border border-black/5 bg-white" aria-hidden>
        <div className="flex h-5 items-center gap-1 px-2" style={{ background: theme.soft }}>
          <div className="h-2 flex-1 rounded-sm bg-white" />
          <div className="h-2 w-6 rounded-sm" style={{ background: theme.accent }} />
        </div>
        <div className="grid grid-cols-3 gap-1 p-2">
          {[0, 1, 2].map((i) => (
            <div key={i} className="space-y-1 rounded-sm border border-black/5 p-1">
              <div className="h-5 rounded-sm" style={{ background: theme.soft }} />
              <div className="h-1 rounded-sm" style={{ background: theme.accent, opacity: 0.5 }} />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (templateId === "professional") {
    return (
      <div className="h-20 overflow-hidden rounded-md border border-black/5 bg-white" aria-hidden>
        <div className="flex h-6 items-center justify-between px-2" style={{ background: theme.accent }}>
          <div className="h-2 w-10 rounded-sm bg-white/80" />
          <div className="h-2 w-8 rounded-sm bg-white/40" />
        </div>
        <div className="space-y-1 p-2">
          <div className="h-2 w-3/4 rounded-sm" style={{ background: theme.soft }} />
          <div className="h-8 rounded-sm" style={{ background: theme.soft }} />
        </div>
      </div>
    );
  }

  return (
    <div className="h-20 overflow-hidden rounded-md border border-black/5 bg-white" aria-hidden>
      <div className="h-10" style={{ background: `linear-gradient(120deg, ${theme.accent}, ${theme.soft})` }} />
      <div className="space-y-1 p-2">
        <div className="h-2 w-2/3 rounded-sm" style={{ background: theme.accent }} />
        <div className="h-1.5 w-1/2 rounded-sm" style={{ background: theme.soft }} />
      </div>
    </div>
  );
}

export function MicrositeTemplatePreviewSheet({ templateId }: { templateId: string }) {
  const theme =
    MICROSITE_TEMPLATE_THEMES.find((t) => t.id === templateId) || MICROSITE_TEMPLATE_THEMES[0];

  return (
    <div className="overflow-hidden rounded-xl border border-[var(--border)] bg-white shadow-lg">
      <div className="px-5 py-4 text-white" style={{ background: theme.accent }}>
        <p className="text-xs uppercase tracking-[0.18em] opacity-80">Microsite theme</p>
        <h3 className="mt-1 font-display text-2xl">{theme.name}</h3>
        <p className="mt-1 text-sm opacity-90">{theme.mood}</p>
      </div>
      <div className="p-4">
        <MicrositeTemplateMiniPreview templateId={theme.id} />
        <div className="mt-4 grid gap-2 sm:grid-cols-3">
          {["Hero", "Listings", "Contact"].map((label) => (
            <div key={label} className="rounded-lg p-3 text-sm" style={{ background: theme.soft }}>
              <p className="text-xs uppercase tracking-wide opacity-60">{label}</p>
              <p className="mt-1 font-medium" style={{ color: theme.accent }}>
                {theme.id === "luxury" && label === "Hero" && "Full-bleed image"}
                {theme.id === "marketplace" && label === "Hero" && "Search-led banner"}
                {theme.id === "professional" && label === "Hero" && "Dealer branding"}
                {label === "Listings" &&
                  (theme.id === "marketplace" ? "Filterable grid" : "Featured strip")}
                {label === "Contact" && "WhatsApp CTA"}
              </p>
            </div>
          ))}
        </div>
        <p className="mt-3 text-sm text-[var(--muted-foreground)]">{theme.blurb}</p>
      </div>
    </div>
  );
}

export function MicrositeTemplatePreviewButton({
  templateId,
  onPreview,
}: {
  templateId: string;
  onPreview: (id: string) => void;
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

export function MicrositeTemplatePreviewModal({
  templateId,
  onClose,
  onUse,
}: {
  templateId: string;
  onClose: () => void;
  onUse: () => void;
}) {
  const theme =
    MICROSITE_TEMPLATE_THEMES.find((t) => t.id === templateId) || MICROSITE_TEMPLATE_THEMES[0];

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
      aria-label={`${theme.name} preview`}
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-[var(--card)] p-4 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-[var(--muted-foreground)]">Template preview</p>
            <h2 className="text-lg font-semibold tracking-tight text-foreground">{theme.name}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md px-2 py-1 text-sm text-[var(--muted-foreground)] hover:bg-[var(--muted)]"
          >
            Close
          </button>
        </div>
        <MicrositeTemplatePreviewSheet templateId={templateId} />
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
