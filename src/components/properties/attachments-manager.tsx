"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, FileText, Loader2, Lock, Plus, RotateCcw, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MEDIA_ACCEPT, MEDIA_MAX_BYTES, MEDIA_MAX_BYTES_DIRECT, MEDIA_TYPES, formatBytes, mimeFromFileName } from "@/lib/media-rules";
import { uploadMedia } from "@/lib/media-upload-client";
import { cn } from "@/lib/utils";

/** A stored floor plan or document, as the listing API returns it. */
export type PropertyAttachment = {
  id: string;
  url: string;
  thumbnail_url?: string | null;
  name: string | null;
  mime_type: string;
  size: number;
};

type Pending = { id: string; file: File; progress: number; error?: string };

let seq = 0;
const nextId = () => `a${Date.now().toString(36)}${(seq += 1)}`;

const MAX_FILES = 10;

/**
 * Floor plans (shown on the website) and private documents (team only) for a property.
 * Same upload behaviour as photos: background uploads, progress, retry, remove, reorder.
 */
export function AttachmentsManager({
  role,
  items,
  setItems,
  listingId,
  directUpload,
  onBusyChange,
}: {
  role: "floor_plan" | "document";
  items: PropertyAttachment[];
  setItems: (fn: (list: PropertyAttachment[]) => PropertyAttachment[]) => void;
  listingId?: string;
  directUpload?: boolean;
  onBusyChange?: (busy: boolean) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<Pending[]>([]);
  const [note, setNote] = useState<string | null>(null);
  const [dropActive, setDropActive] = useState(false);
  const max = (directUpload ? MEDIA_MAX_BYTES_DIRECT : MEDIA_MAX_BYTES).document;
  const isPlan = role === "floor_plan";
  const busy = pending.some((p) => !p.error);
  useEffect(() => onBusyChange?.(busy), [busy, onBusyChange]);

  async function start(p: Pending) {
    const res = await uploadMedia(p.file, { module: "properties", role, entityId: listingId }, (progress) =>
      setPending((list) => list.map((x) => (x.id === p.id ? { ...x, progress } : x))),
    );
    if (res.ok) {
      setItems((list) => [
        ...list,
        {
          id: res.asset.id,
          url: res.asset.url,
          thumbnail_url: res.asset.thumbnail_url,
          name: res.asset.name || p.file.name,
          mime_type: res.asset.mime_type,
          size: res.asset.size,
        },
      ]);
      setPending((list) => list.filter((x) => x.id !== p.id));
    } else {
      setPending((list) => list.map((x) => (x.id === p.id ? { ...x, error: res.error } : x)));
    }
  }

  async function add(files: FileList | File[] | null | undefined) {
    if (!files) return;
    setNote(null);
    const room = MAX_FILES - items.length - pending.length;
    const msgs: string[] = [];
    const accepted: Pending[] = [];
    for (const file of Array.from(files)) {
      const type = file.type || mimeFromFileName(file.name) || "";
      if (!(type in MEDIA_TYPES.document)) msgs.push(`${file.name}: use a PDF, JPG, PNG or WebP file.`);
      else if (file.size > max) msgs.push(`${file.name}: too big. Keep it under ${formatBytes(max)}.`);
      else if (accepted.length < room) accepted.push({ id: nextId(), file, progress: 0 });
      else msgs.push(`${file.name}: only ${MAX_FILES} files here.`);
    }
    if (msgs.length) setNote(msgs.join(" "));
    if (!accepted.length) return;
    setPending((list) => [...list, ...accepted]);
    for (const p of accepted) await start(p);
  }

  function move(from: number, to: number) {
    if (to < 0 || to >= items.length) return;
    setItems((list) => {
      const next = [...list];
      const [x] = next.splice(from, 1);
      next.splice(to, 0, x);
      return next;
    });
  }

  return (
    <section className="space-y-3">
      <div>
        <h3 className="flex items-center gap-1.5 text-sm font-medium text-foreground">
          {isPlan ? "Floor plans" : "Documents"}
          <span className="text-xs font-normal text-muted-foreground">optional</span>
          {!isPlan ? (
            <span className="inline-flex items-center gap-1 rounded-sm bg-muted px-1.5 py-0.5 text-[11px] font-normal text-muted-foreground">
              <Lock className="h-3 w-3" aria-hidden /> Only your team
            </span>
          ) : null}
        </h3>
        <p className="text-xs text-muted-foreground">
          {isPlan
            ? `Shown on your website. PDF, JPG, PNG or WebP up to ${formatBytes(max)}.`
            : `Papers like the sale deed, NOC or brochure. Never shown on your website. PDF or image up to ${formatBytes(max)}.`}
        </p>
      </div>

      <input
        ref={input}
        type="file"
        multiple
        accept={MEDIA_ACCEPT.document}
        className="sr-only"
        aria-label={isPlan ? "Choose floor plans" : "Choose documents"}
        onChange={(e) => {
          void add(e.target.files);
          e.target.value = "";
        }}
      />

      <div
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes("Files")) {
            e.preventDefault();
            setDropActive(true);
          }
        }}
        onDragLeave={() => setDropActive(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDropActive(false);
          if (e.dataTransfer.files?.length) void add(e.dataTransfer.files);
        }}
        className={cn(
          "rounded-lg border border-dashed p-2 transition-colors",
          dropActive ? "border-primary bg-brand-soft" : "border-border",
        )}
      >
        {items.length === 0 && pending.length === 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-2 px-2 py-3">
            <p className="text-sm text-muted-foreground">Drop files here, or</p>
            <Button type="button" variant="outline" size="sm" onClick={() => input.current?.click()}>
              <Plus /> {isPlan ? "Add floor plan" : "Add document"}
            </Button>
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {items.map((it, i) => (
              <li key={it.id} className="flex items-center gap-3 px-2 py-2">
                {it.mime_type.startsWith("image/") && (it.thumbnail_url || isPlan) ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={it.thumbnail_url || it.url}
                    alt=""
                    className="h-10 w-12 shrink-0 rounded-md border border-border object-cover"
                  />
                ) : (
                  <span className="grid h-10 w-12 shrink-0 place-items-center rounded-md border border-border bg-muted text-muted-foreground">
                    <FileText className="h-4 w-4" aria-hidden />
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <a
                    href={isPlan ? it.url : `/api/media/${it.id}/download?inline=1`}
                    target="_blank"
                    rel="noreferrer"
                    className="block truncate text-sm text-foreground hover:underline"
                    title={it.name || undefined}
                  >
                    {it.name || "File"}
                  </a>
                  <p className="text-xs text-muted-foreground">{formatBytes(it.size)}</p>
                </div>
                <div className="flex">
                  <IconBtn label="Move up" disabled={i === 0} onClick={() => move(i, i - 1)}>
                    <ArrowLeft className="rotate-90" />
                  </IconBtn>
                  <IconBtn label="Move down" disabled={i === items.length - 1} onClick={() => move(i, i + 1)}>
                    <ArrowRight className="rotate-90" />
                  </IconBtn>
                  <IconBtn label="Remove" onClick={() => setItems((list) => list.filter((x) => x.id !== it.id))}>
                    <Trash2 />
                  </IconBtn>
                </div>
              </li>
            ))}
            {pending.map((p) => (
              <li key={p.id} className="flex items-center gap-3 px-2 py-2">
                <span className="grid h-10 w-12 shrink-0 place-items-center rounded-md border border-border bg-muted text-muted-foreground">
                  {p.error ? <FileText className="h-4 w-4" aria-hidden /> : <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
                </span>
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="truncate text-sm text-foreground">{p.file.name}</p>
                  {p.error ? (
                    <p className="text-xs text-destructive">{p.error}</p>
                  ) : (
                    <div
                      className="h-1 overflow-hidden rounded-full bg-muted"
                      role="progressbar"
                      aria-valuenow={p.progress}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-label={`Uploading ${p.file.name}`}
                    >
                      <div className="h-full bg-primary transition-[width]" style={{ width: `${p.progress}%` }} />
                    </div>
                  )}
                </div>
                {p.error ? (
                  <div className="flex">
                    <IconBtn
                      label="Try again"
                      onClick={() => {
                        const retry = { ...p, error: undefined, progress: 0 };
                        setPending((list) => list.map((x) => (x.id === p.id ? retry : x)));
                        void start(retry);
                      }}
                    >
                      <RotateCcw />
                    </IconBtn>
                    <IconBtn label="Remove" onClick={() => setPending((list) => list.filter((x) => x.id !== p.id))}>
                      <X />
                    </IconBtn>
                  </div>
                ) : (
                  <span className="tabular text-xs text-muted-foreground">{p.progress}%</span>
                )}
              </li>
            ))}
            {items.length + pending.length < MAX_FILES ? (
              <li className="px-2 py-2">
                <Button type="button" variant="ghost" size="sm" onClick={() => input.current?.click()}>
                  <Plus /> {isPlan ? "Add floor plan" : "Add document"}
                </Button>
              </li>
            ) : null}
          </ul>
        )}
      </div>
      {note ? (
        <p className="text-xs text-destructive" role="alert">
          {note}
        </p>
      ) : null}
    </section>
  );
}

function IconBtn({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="grid h-7 w-7 place-items-center rounded-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-30 [&_svg]:h-3.5 [&_svg]:w-3.5"
    >
      {children}
    </button>
  );
}
