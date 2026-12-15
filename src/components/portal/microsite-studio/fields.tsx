"use client";

import { useState } from "react";
import { ChevronDown, ImagePlus, Loader2, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MEDIA_ACCEPT, MEDIA_MAX_BYTES, MEDIA_TYPES, formatBytes, mimeFromFileName } from "@/lib/media-rules";
import { uploadMedia } from "@/lib/media-upload-client";
import { cn } from "@/lib/utils";

export const textareaClass =
  "w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground shadow-xs placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

export function Field({
  label,
  hint,
  htmlFor,
  count,
  max,
  children,
  className,
}: {
  label: string;
  hint?: React.ReactNode;
  htmlFor?: string;
  count?: number;
  max?: number;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <div className="flex items-baseline justify-between gap-3">
        <Label htmlFor={htmlFor}>{label}</Label>
        {max != null && count != null ? (
          <span className={cn("text-xs tabular-nums", count > max ? "text-warning" : "text-muted-foreground")}>
            {count}/{max}
          </span>
        ) : null}
      </div>
      {children}
      {hint ? <p className="text-xs leading-5 text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

/** A titled group inside a panel. Collapsible so long panels stay scannable. */
export function Group({
  title,
  description,
  defaultOpen = true,
  badge,
  children,
}: {
  title: string;
  description?: string;
  defaultOpen?: boolean;
  badge?: React.ReactNode;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="border-b border-border last:border-b-0">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-start justify-between gap-3 px-5 py-4 text-left hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        <span className="min-w-0">
          <span className="flex items-center gap-2 text-sm font-semibold">
            {title}
            {badge}
          </span>
          {description ? <span className="mt-0.5 block text-[13px] text-muted-foreground">{description}</span> : null}
        </span>
        <ChevronDown className={cn("mt-0.5 h-4 w-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")} aria-hidden />
      </button>
      {open ? <div className="space-y-4 px-5 pb-5">{children}</div> : null}
    </section>
  );
}

export function Segmented<T extends string | number>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-md border border-border bg-muted p-0.5">
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          onClick={() => onChange(o.value)}
          className={cn(
            "h-8 rounded-[5px] px-3 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            o.value === value ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Switch({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:opacity-50",
        checked ? "bg-primary" : "bg-input",
      )}
    >
      <span className={cn("inline-block h-4 w-4 rounded-full bg-card shadow transition-transform", checked ? "translate-x-[18px]" : "translate-x-0.5")} />
    </button>
  );
}

type Role = "logo" | "favicon" | "banner" | "about" | "section";

/** Upload to the central media store (tenant's microsite folder) and return the public URL. */
export function useUploader(onError: (msg: string | null) => void) {
  const [busy, setBusy] = useState<Record<string, number>>({});
  async function upload(file: File | null | undefined, slot: string, role: Role): Promise<string | null> {
    if (!file) return null;
    const kind = role === "favicon" ? "icon" : role === "logo" ? "logo" : "image";
    const type = file.type || mimeFromFileName(file.name) || "";
    if (!(type in MEDIA_TYPES[kind])) {
      onError(role === "favicon" ? "Use a PNG or ICO file for the favicon." : role === "logo" ? "Use a PNG or JPG image for the logo." : "Use a JPG, PNG or WebP image.");
      return null;
    }
    if (file.size > MEDIA_MAX_BYTES[kind]) {
      onError(`Image must be under ${formatBytes(MEDIA_MAX_BYTES[kind])}.`);
      return null;
    }
    onError(null);
    setBusy((b) => ({ ...b, [slot]: 0 }));
    const res = await uploadMedia(file, { module: "microsites", role, entityId: "main" }, (pct) => setBusy((b) => ({ ...b, [slot]: pct })));
    setBusy((b) => {
      const next = { ...b };
      delete next[slot];
      return next;
    });
    if (res.ok) return res.asset.url;
    onError(res.error);
    return null;
  }
  return { upload, busy, uploading: Object.keys(busy).length > 0 };
}

export function UploadButton({
  label = "Upload",
  accept,
  busy,
  onFile,
  size = "sm",
}: {
  label?: string;
  accept: keyof typeof MEDIA_ACCEPT;
  busy?: number;
  onFile: (f: File) => void;
  size?: "sm" | "default";
}) {
  return (
    <label
      className={cn(
        "inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-border bg-card px-3 text-[13px] font-medium shadow-xs hover:bg-accent focus-within:ring-2 focus-within:ring-ring",
        size === "sm" ? "h-8" : "h-9",
        busy != null && "pointer-events-none opacity-70",
      )}
    >
      {busy != null ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <ImagePlus className="h-4 w-4" aria-hidden />}
      {busy != null ? `Uploading ${busy}%` : label}
      <input
        type="file"
        accept={MEDIA_ACCEPT[accept]}
        className="sr-only"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onFile(f);
          e.target.value = "";
        }}
      />
    </label>
  );
}

/** Editable list of small records with add/remove; keeps the UI identical across content types. */
export function ListEditor<T>({
  items,
  onChange,
  blank,
  addLabel,
  render,
  max = 12,
  empty,
}: {
  items: T[];
  onChange: (items: T[]) => void;
  blank: T;
  addLabel: string;
  render: (item: T, update: (patch: Partial<T>) => void, index: number) => React.ReactNode;
  max?: number;
  empty?: string;
}) {
  return (
    <div className="space-y-2">
      {items.length === 0 && empty ? <p className="rounded-md border border-dashed border-border px-3 py-3 text-[13px] text-muted-foreground">{empty}</p> : null}
      {items.map((item, i) => (
        <div key={i} className="relative rounded-md border border-border bg-card p-3 pr-11">
          {render(item, (patch) => onChange(items.map((it, j) => (j === i ? { ...it, ...patch } : it))), i)}
          <button
            type="button"
            onClick={() => onChange(items.filter((_, j) => j !== i))}
            className="absolute right-2 top-2 rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-destructive"
            aria-label="Remove"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      ))}
      {items.length < max ? (
        <Button type="button" size="sm" variant="outline" onClick={() => onChange([...items, { ...blank }])}>
          <Plus /> {addLabel}
        </Button>
      ) : null}
    </div>
  );
}

export { Input };
