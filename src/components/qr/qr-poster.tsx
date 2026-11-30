"use client";

import { getQrTemplate, type QrTemplateId } from "@/lib/qr-templates";
import { formatInr } from "@/lib/utils";

export type QrPosterData = {
  templateId: QrTemplateId | string;
  kind: string;
  targetUrl: string;
  qrDataUrl: string;
  businessName: string;
  ownerName?: string | null;
  phone?: string | null;
  whatsapp?: string | null;
  email?: string | null;
  city?: string | null;
  logoUrl?: string | null;
  primaryColor?: string | null;
  accentColor?: string | null;
  listingTitle?: string | null;
  listingCode?: string | null;
  listingLocality?: string | null;
  listingPrice?: number | null;
  listingType?: string | null;
  propertyImage?: string | null;
  heroTitle?: string | null;
};

export function QrPoster({
  data,
  className = "",
}: {
  data: QrPosterData;
  className?: string;
}) {
  const theme = getQrTemplate(data.templateId);
  const accent = data.primaryColor || theme.accent;
  const soft = data.accentColor ? `${data.accentColor}22` : theme.soft;
  const image =
    data.propertyImage ||
    "https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?w=900&q=80";
  const isProperty = data.kind === "property" && Boolean(data.listingTitle);
  const scanLabel = isProperty
    ? "Scan for property"
    : data.kind === "visiting_card"
      ? "Scan visiting card"
      : "Scan microsite";
  const title = isProperty
    ? data.listingTitle!
    : data.kind === "visiting_card"
      ? data.ownerName || data.businessName || "Dealer contact"
      : data.businessName || data.heroTitle || "Visit our microsite";
  const subtitle = isProperty
    ? [data.listingCode, data.listingLocality || data.city, data.listingType]
        .filter(Boolean)
        .join(" · ")
    : [data.city, data.phone || data.whatsapp].filter(Boolean).join(" · ");

  if (data.templateId === "board") {
    return (
      <div
        className={`relative overflow-hidden text-white ${className}`}
        style={{ background: theme.paper, width: 420, minHeight: 560 }}
        data-qr-poster
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={image} alt="" className="absolute inset-0 h-full w-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-black/20" />
        <div className="relative flex h-full min-h-[560px] flex-col justify-between p-5">
          <div className="flex items-center gap-2">
            {data.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={data.logoUrl} alt="" className="h-10 w-10 rounded-md object-cover" />
            ) : null}
            <div>
              <p className="text-xs uppercase tracking-[0.18em] text-white/70">
                {data.businessName}
              </p>
              <p className="text-sm text-white/90">{data.ownerName}</p>
            </div>
          </div>
          <div className="flex items-end justify-between gap-4">
            <div className="min-w-0 flex-1">
              <p className="text-xs uppercase tracking-wide text-white/70">{scanLabel}</p>
              <h3 className="mt-1 font-display text-2xl leading-tight">{title}</h3>
              {subtitle ? <p className="mt-1 text-sm text-white/80">{subtitle}</p> : null}
              {isProperty && data.listingPrice != null ? (
                <p className="mt-3 text-xl font-semibold" style={{ color: theme.soft }}>
                  {formatInr(data.listingPrice)}
                </p>
              ) : null}
              <p className="mt-3 text-xs text-white/70">
                {isProperty
                  ? "Opens property images & dealer details"
                  : "Opens microsite with listings & contact"}
              </p>
            </div>
            <div className="shrink-0 rounded-lg bg-white p-2 shadow-lg">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={data.qrDataUrl} alt="QR code" className="h-28 w-28" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (data.templateId === "card") {
    return (
      <div
        className={`overflow-hidden border ${className}`}
        style={{
          background: theme.paper,
          borderColor: soft,
          color: theme.ink,
          width: 420,
          minHeight: 240,
        }}
        data-qr-poster
      >
        <div className="flex min-h-[240px]">
          <div className="flex w-[38%] flex-col justify-between p-4 text-white" style={{ background: accent }}>
            <div>
              {data.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={data.logoUrl}
                  alt=""
                  className="mb-3 h-12 w-12 rounded-md object-cover ring-2 ring-white/40"
                />
              ) : (
                <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-md bg-white/15 text-lg font-display">
                  {(data.businessName || "S").slice(0, 1)}
                </div>
              )}
              <p className="font-display text-lg leading-tight">{data.businessName}</p>
              <p className="mt-1 text-xs text-white/80">{data.ownerName}</p>
            </div>
            <div className="space-y-0.5 text-xs text-white/85">
              {data.phone ? <p>{data.phone}</p> : null}
              {data.whatsapp ? <p>WA {data.whatsapp}</p> : null}
              {data.city ? <p>{data.city}</p> : null}
            </div>
          </div>
          <div className="flex flex-1 flex-col justify-between p-4">
            <div>
              <p className="text-[10px] uppercase tracking-[0.16em] text-[var(--muted-foreground)]">
                {scanLabel}
              </p>
              <h3 className="mt-1 font-display text-lg leading-snug" style={{ color: accent }}>
                {title}
              </h3>
              {subtitle ? <p className="mt-1 text-xs text-[var(--muted-foreground)]">{subtitle}</p> : null}
              {isProperty && data.listingPrice != null ? (
                <p className="mt-2 text-sm font-semibold">{formatInr(data.listingPrice)}</p>
              ) : null}
            </div>
            <div className="flex items-end justify-between gap-2">
              <p className="max-w-[140px] truncate font-mono text-[9px] text-[var(--muted-foreground)]">
                {data.targetUrl}
              </p>
              <div className="rounded-md border border-[var(--border)] bg-white p-1">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={data.qrDataUrl} alt="QR code" className="h-20 w-20" />
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // classic
  return (
    <div
      className={`overflow-hidden border bg-white ${className}`}
      style={{ borderColor: soft, color: theme.ink, width: 420, minHeight: 560 }}
      data-qr-poster
    >
      <div className="relative h-48 overflow-hidden" style={{ background: soft }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={image} alt="" className="h-full w-full object-cover" />
        <div
          className="absolute left-3 top-3 rounded-md px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-white"
          style={{ background: accent }}
        >
          {data.kind.replace(/_/g, " ")}
        </div>
      </div>
      <div className="space-y-4 p-5">
        <div className="flex items-start gap-3">
          {data.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={data.logoUrl} alt="" className="h-12 w-12 rounded-md object-cover" />
          ) : null}
          <div className="min-w-0">
            <p className="text-xs uppercase tracking-wide text-[var(--muted-foreground)]">
              {data.businessName}
            </p>
            <h3 className="font-display text-xl leading-snug" style={{ color: accent }}>
              {title}
            </h3>
            {subtitle ? <p className="mt-1 text-sm text-[var(--muted-foreground)]">{subtitle}</p> : null}
          </div>
        </div>

        {isProperty && data.listingPrice != null ? (
          <p className="text-2xl font-semibold">{formatInr(data.listingPrice)}</p>
        ) : null}

        <div className="grid grid-cols-2 gap-2 text-xs">
          <div className="rounded-lg p-2" style={{ background: soft }}>
            <p className="uppercase tracking-wide opacity-60">Dealer</p>
            <p className="mt-0.5 font-medium">{data.ownerName || data.businessName}</p>
          </div>
          <div className="rounded-lg p-2" style={{ background: soft }}>
            <p className="uppercase tracking-wide opacity-60">Contact</p>
            <p className="mt-0.5 font-medium">{data.phone || data.whatsapp || "—"}</p>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] p-3">
          <div className="min-w-0">
            <p className="text-xs uppercase tracking-wide text-[var(--muted-foreground)]">{scanLabel}</p>
            <p className="mt-1 truncate font-mono text-[10px] text-[var(--muted-foreground)]">
              {data.targetUrl}
            </p>
            <p className="mt-2 text-xs text-[var(--muted-foreground)]">
              {isProperty
                ? "Property images & full microsite details"
                : "Microsite listings, branding & contact"}
            </p>
          </div>
          <div className="shrink-0 rounded-md bg-white p-1 shadow-sm">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={data.qrDataUrl} alt="QR code" className="h-28 w-28" />
          </div>
        </div>
      </div>
    </div>
  );
}
