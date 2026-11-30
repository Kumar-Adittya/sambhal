"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import html2canvas from "html2canvas";
import { jsPDF } from "jspdf";
import { Eye } from "lucide-react";
import { Button } from "@/components/ui/button";
import { QrPoster, type QrPosterData } from "@/components/qr/qr-poster";
import { getQrTemplate } from "@/lib/qr-templates";

export function QrViewDialog({
  qrId,
  onClose,
}: {
  qrId: string;
  onClose: () => void;
}) {
  const posterRef = useRef<HTMLDivElement>(null);
  const [data, setData] = useState<QrPosterData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"jpeg" | "pdf" | null>(null);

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

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/qr/${qrId}`);
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(typeof json.error === "string" ? json.error : "Failed to load QR");
        }
        if (!cancelled) setData(json.poster as QrPosterData);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Failed to load");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [qrId]);

  async function capture() {
    const node = posterRef.current?.querySelector("[data-qr-poster]") as HTMLElement | null;
    if (!node) throw new Error("Poster not ready");
    return html2canvas(node, {
      scale: 2,
      useCORS: true,
      allowTaint: true,
      backgroundColor: "#ffffff",
    });
  }

  async function downloadJpeg() {
    setBusy("jpeg");
    try {
      const canvas = await capture();
      const link = document.createElement("a");
      link.download = `sambhal-qr-${qrId.slice(0, 8)}.jpeg`;
      link.href = canvas.toDataURL("image/jpeg", 0.92);
      link.click();
    } catch (err) {
      setError(err instanceof Error ? err.message : "JPEG export failed");
    } finally {
      setBusy(null);
    }
  }

  async function downloadPdf() {
    setBusy("pdf");
    try {
      const canvas = await capture();
      const img = canvas.toDataURL("image/jpeg", 0.92);
      const pdf = new jsPDF({
        orientation: canvas.width >= canvas.height ? "landscape" : "portrait",
        unit: "pt",
        format: "a4",
      });
      const pageW = pdf.internal.pageSize.getWidth();
      const pageH = pdf.internal.pageSize.getHeight();
      const margin = 28;
      const maxW = pageW - margin * 2;
      const maxH = pageH - margin * 2;
      const ratio = Math.min(maxW / canvas.width, maxH / canvas.height);
      const w = canvas.width * ratio;
      const h = canvas.height * ratio;
      const x = (pageW - w) / 2;
      const y = (pageH - h) / 2;
      pdf.addImage(img, "JPEG", x, y, w, h);
      pdf.save(`sambhal-qr-${qrId.slice(0, 8)}.pdf`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "PDF export failed");
    } finally {
      setBusy(null);
    }
  }

  if (typeof document === "undefined") return null;

  const theme = data ? getQrTemplate(data.templateId) : null;

  return createPortal(
    <div
      className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/45 p-4"
      style={{ top: 0, left: 0, right: 0, bottom: 0 }}
      role="dialog"
      aria-modal="true"
      aria-label="View QR poster"
      onClick={onClose}
    >
      <div
        className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-[var(--card)] p-4 shadow-2xl md:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-wide text-[var(--muted-foreground)]">QR poster</p>
            <h2 className="font-display text-2xl text-[var(--primary)]">
              {theme?.name || "View & download"}
            </h2>
            {data?.listingTitle ? (
              <p className="mt-1 text-sm text-[var(--muted-foreground)]">{data.listingTitle}</p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md px-2 py-1 text-sm text-[var(--muted-foreground)] hover:bg-[var(--muted)]"
          >
            Close
          </button>
        </div>

        {loading ? (
          <p className="py-16 text-center text-sm text-[var(--muted-foreground)]">Loading poster…</p>
        ) : error ? (
          <p className="py-10 text-center text-sm text-destructive">{error}</p>
        ) : data ? (
          <div className="grid gap-6 lg:grid-cols-[1fr_auto]">
            <div ref={posterRef} className="flex justify-center overflow-auto rounded-xl bg-[var(--muted)] p-4">
              <QrPoster data={data} />
            </div>
            <div className="space-y-3 lg:w-56">
              <p className="text-sm text-[var(--muted-foreground)]">
                Scan opens the property microsite URL with images and dealer details.
              </p>
              <p className="break-all rounded-lg border border-[var(--border)] bg-card p-2 font-mono text-[10px]">
                {data.targetUrl}
              </p>
              <Button
                type="button"
                className="w-full"
                disabled={!!busy}
                onClick={downloadJpeg}
              >
                {busy === "jpeg" ? "Preparing…" : "Download JPEG"}
              </Button>
              <Button
                type="button"
                variant="outline"
                className="w-full"
                disabled={!!busy}
                onClick={downloadPdf}
              >
                {busy === "pdf" ? "Preparing…" : "Download PDF"}
              </Button>
              <a
                href={data.targetUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-10 w-full items-center justify-center rounded-md border border-[var(--border)] px-4 text-sm hover:bg-[var(--muted)]"
              >
                Open target URL
              </a>
            </div>
          </div>
        ) : null}
      </div>
    </div>,
    document.body,
  );
}

export function QrViewButton({ qrId }: { qrId: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        type="button"
        size="sm"
        variant="ghost"
        className="h-8 w-8 p-0"
        aria-label="View QR poster"
        title="View"
        onClick={() => setOpen(true)}
      >
        <Eye className="h-4 w-4" />
      </Button>
      {open ? <QrViewDialog qrId={qrId} onClose={() => setOpen(false)} /> : null}
    </>
  );
}
