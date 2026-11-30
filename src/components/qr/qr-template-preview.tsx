"use client";

import { Eye } from "lucide-react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { getQrTemplate, QR_TEMPLATES, type QrTemplateId } from "@/lib/qr-templates";

export function QrTemplateMiniPreview({ templateId }: { templateId: string }) {
  const theme = getQrTemplate(templateId);

  if (templateId === "board") {
    return (
      <div
        className="relative h-24 overflow-hidden rounded-md border border-black/10"
        style={{ background: theme.paper }}
        aria-hidden
      >
        <div
          className="absolute inset-0 opacity-80"
          style={{
            background: `linear-gradient(160deg, ${theme.accent} 0%, ${theme.soft} 55%, ${theme.paper} 100%)`,
          }}
        />
        <div className="absolute bottom-2 left-2 right-10 space-y-1">
          <div className="h-2 w-2/3 rounded-sm bg-white/80" />
          <div className="h-1.5 w-1/2 rounded-sm bg-white/50" />
        </div>
        <div className="absolute bottom-2 right-2 h-8 w-8 rounded-sm bg-white p-0.5">
          <div className="h-full w-full" style={{ background: theme.accent }} />
        </div>
      </div>
    );
  }

  if (templateId === "card") {
    return (
      <div
        className="flex h-24 overflow-hidden rounded-md border border-black/10"
        style={{ background: theme.paper }}
        aria-hidden
      >
        <div className="w-1/3 p-2" style={{ background: theme.accent }}>
          <div className="mt-6 h-8 w-8 rounded-sm bg-white/90" />
        </div>
        <div className="flex flex-1 flex-col justify-between p-2">
          <div className="space-y-1">
            <div className="h-2 w-3/4 rounded-sm" style={{ background: theme.accent }} />
            <div className="h-1.5 w-1/2 rounded-sm" style={{ background: theme.soft }} />
          </div>
          <div className="ml-auto h-7 w-7 rounded-sm border" style={{ borderColor: theme.soft }}>
            <div className="m-0.5 h-full w-full" style={{ background: theme.accent }} />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="h-24 overflow-hidden rounded-md border border-black/10"
      style={{ background: theme.paper }}
      aria-hidden
    >
      <div className="h-10" style={{ background: theme.soft }} />
      <div className="flex items-end justify-between gap-2 p-2">
        <div className="space-y-1">
          <div className="h-2 w-16 rounded-sm" style={{ background: theme.accent }} />
          <div className="h-1.5 w-12 rounded-sm" style={{ background: theme.soft }} />
        </div>
        <div className="h-8 w-8 rounded-sm border border-[var(--border)] p-0.5">
          <div className="h-full w-full" style={{ background: theme.accent }} />
        </div>
      </div>
    </div>
  );
}

export function QrTemplatePreviewSheet({ templateId }: { templateId: string }) {
  const theme = getQrTemplate(templateId);
  return (
    <div className="overflow-hidden rounded-xl border border-[var(--border)] bg-white shadow-lg">
      <div className="px-5 py-4 text-white" style={{ background: theme.accent }}>
        <p className="text-xs uppercase tracking-[0.18em] opacity-80">QR poster template</p>
        <h3 className="mt-1 font-display text-2xl">{theme.name}</h3>
        <p className="mt-1 text-sm opacity-90">{theme.mood}</p>
      </div>
      <div className="space-y-4 p-4">
        <QrTemplateMiniPreview templateId={theme.id} />
        <div className="grid gap-2 sm:grid-cols-3">
          {["Photo", "Details", "QR"].map((label) => (
            <div key={label} className="rounded-lg p-3 text-sm" style={{ background: theme.soft }}>
              <p className="text-xs uppercase tracking-wide opacity-60">{label}</p>
              <p className="mt-1 font-medium" style={{ color: theme.accent }}>
                {label === "Photo" &&
                  (theme.id === "board"
                    ? "Full-bleed property"
                    : theme.id === "card"
                      ? "Dealer brand panel"
                      : "Hero property crop")}
                {label === "Details" &&
                  (theme.id === "card"
                    ? "Phone · WhatsApp · city"
                    : "Title · price · locality")}
                {label === "QR" && "Scan opens microsite URL"}
              </p>
            </div>
          ))}
        </div>
        <p className="text-sm text-[var(--muted-foreground)]">{theme.blurb}</p>
        <p className="text-xs text-[var(--muted-foreground)]">Best for: {theme.bestFor}</p>
      </div>
    </div>
  );
}

export function QrTemplatePreviewModal({
  templateId,
  onClose,
  onUse,
}: {
  templateId: string;
  onClose: () => void;
  onUse: () => void;
}) {
  const theme = getQrTemplate(templateId);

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
            <p className="text-xs uppercase tracking-wide text-[var(--muted-foreground)]">Template preview</p>
            <h2 className="font-display text-xl text-[var(--primary)]">{theme.name}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md px-2 py-1 text-sm text-[var(--muted-foreground)] hover:bg-[var(--muted)]"
          >
            Close
          </button>
        </div>
        <QrTemplatePreviewSheet templateId={templateId} />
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

export function QrTemplatePicker({
  value,
  onChange,
}: {
  value: QrTemplateId;
  onChange: (id: QrTemplateId) => void;
}) {
  const [previewId, setPreviewId] = useState<string | null>(null);

  return (
    <>
      <div className="grid gap-2 sm:grid-cols-3">
        {QR_TEMPLATES.map((theme) => {
          const selected = value === theme.id;
          return (
            <div
              key={theme.id}
              role="button"
              tabIndex={0}
              onClick={() => onChange(theme.id)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onChange(theme.id);
                }
              }}
              className={`cursor-pointer rounded-lg border p-2 text-left transition ${
                selected
                  ? "border-[var(--primary)] bg-[var(--brand-soft)]"
                  : "border-[var(--border)] hover:border-[var(--primary)]"
              }`}
            >
              <div className="mb-2 flex items-start justify-between gap-1">
                <p className="text-sm font-medium">{theme.name}</p>
                <button
                  type="button"
                  aria-label={`Preview ${theme.name}`}
                  title="Preview template"
                  onClick={(e) => {
                    e.stopPropagation();
                    setPreviewId(theme.id);
                  }}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[var(--border)] bg-white/90 text-[var(--foreground)] shadow-sm hover:bg-[var(--brand-soft)] hover:text-[var(--primary)]"
                >
                  <Eye className="h-4 w-4" />
                </button>
              </div>
              <QrTemplateMiniPreview templateId={theme.id} />
              <p className="mt-2 text-[11px] text-[var(--muted-foreground)]">{theme.blurb}</p>
            </div>
          );
        })}
      </div>
      {previewId && (
        <QrTemplatePreviewModal
          templateId={previewId}
          onClose={() => setPreviewId(null)}
          onUse={() => {
            onChange(previewId as QrTemplateId);
            setPreviewId(null);
          }}
        />
      )}
    </>
  );
}
