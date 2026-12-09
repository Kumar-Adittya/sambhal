"use client";

import { useEffect, useRef, useState, type Dispatch, type DragEvent, type SetStateAction } from "react";
import { ArrowLeft, ArrowRight, ImagePlus, Link2, Loader2, RotateCcw, Star, Trash2, Video, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  LISTING_MAX_PHOTOS,
  LISTING_PHOTO_ACCEPT,
  LISTING_PHOTO_MAX_BYTES,
  LISTING_PHOTO_TYPES,
  LISTING_VIDEO_ACCEPT,
  LISTING_VIDEO_MAX_BYTES,
  LISTING_VIDEO_TYPES,
  formatMb,
  mimeFromName,
} from "@/lib/listing-media";
import { cn } from "@/lib/utils";

type Upload = {
  id: string;
  file: File;
  name: string;
  preview: string;
  progress: number;
  error?: string;
};

type UploadResult = { ok: true; url: string } | { ok: false; error: string };

/** POST one file with progress. Never throws: failures come back as a message. */
function uploadFile(file: File, kind: "photo" | "video", onProgress: (pct: number) => void): Promise<UploadResult> {
  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    const fd = new FormData();
    fd.append("kind", kind);
    fd.append("file", file);
    xhr.open("POST", "/api/listings/media");
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(Math.min(99, Math.round((e.loaded / e.total) * 100)));
    };
    xhr.onload = () => {
      let data: { url?: string; error?: string } = {};
      try {
        data = JSON.parse(xhr.responseText || "{}");
      } catch {
        /* keep empty */
      }
      if (xhr.status >= 200 && xhr.status < 300 && data.url) resolve({ ok: true, url: data.url });
      else resolve({ ok: false, error: data.error || "Upload failed. Try again." });
    };
    xhr.onerror = () => resolve({ ok: false, error: "No connection. Try again." });
    xhr.send(fd);
  });
}

function checkFile(file: File, kind: "photo" | "video"): string | null {
  const type = file.type || mimeFromName(file.name) || "";
  const allowed = kind === "video" ? LISTING_VIDEO_TYPES : LISTING_PHOTO_TYPES;
  const max = kind === "video" ? LISTING_VIDEO_MAX_BYTES : LISTING_PHOTO_MAX_BYTES;
  if (!(type in allowed)) {
    return kind === "video" ? "Use an MP4, WebM or MOV video." : "Use a JPG, PNG or WebP photo.";
  }
  if (file.size > max) return `Too big. Keep it under ${formatMb(max)}.`;
  return null;
}

let seq = 0;
const nextId = () => `u${Date.now().toString(36)}${(seq += 1)}`;

/**
 * Photos (first one is the cover, as on the website) and one video.
 * Uploads run in the background; a failed upload never clears the rest of the form.
 */
export function MediaManager({
  images,
  setImages,
  video,
  setVideo,
  onBusyChange,
}: {
  images: string[];
  setImages: Dispatch<SetStateAction<string[]>>;
  video: string;
  setVideo: (v: string) => void;
  onBusyChange?: (busy: boolean) => void;
}) {
  const photoInput = useRef<HTMLInputElement>(null);
  const videoInput = useRef<HTMLInputElement>(null);
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [videoUpload, setVideoUpload] = useState<{ name: string; progress: number; error?: string; file: File } | null>(null);
  const [dropActive, setDropActive] = useState(false);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [linkOpen, setLinkOpen] = useState(false);
  const [link, setLink] = useState("");
  const [videoLinkOpen, setVideoLinkOpen] = useState(false);
  const [videoLink, setVideoLink] = useState("");

  const busy = uploads.some((u) => !u.error) || Boolean(videoUpload && !videoUpload.error);
  useEffect(() => onBusyChange?.(busy), [busy, onBusyChange]);
  useEffect(
    () => () => uploads.forEach((u) => URL.revokeObjectURL(u.preview)),
    // revoke previews only on unmount
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  async function startPhoto(u: Upload) {
    const res = await uploadFile(u.file, "photo", (progress) =>
      setUploads((list) => list.map((x) => (x.id === u.id ? { ...x, progress } : x))),
    );
    if (res.ok) {
      setImages((list) => [...list, res.url]);
      setUploads((list) => list.filter((x) => x.id !== u.id));
      URL.revokeObjectURL(u.preview);
    } else {
      setUploads((list) => list.map((x) => (x.id === u.id ? { ...x, error: res.error } : x)));
    }
  }

  async function addPhotos(files: FileList | File[] | null | undefined) {
    if (!files) return;
    setNote(null);
    const room = LISTING_MAX_PHOTOS - images.length - uploads.length;
    const list = Array.from(files);
    const rejected: string[] = [];
    const accepted: Upload[] = [];
    for (const file of list) {
      const problem = checkFile(file, "photo");
      if (problem) rejected.push(`${file.name}: ${problem}`);
      else if (accepted.length < room)
        accepted.push({ id: nextId(), file, name: file.name, preview: URL.createObjectURL(file), progress: 0 });
    }
    const overflow = list.length - rejected.length - accepted.length;
    const msgs = [...rejected];
    if (overflow > 0) msgs.push(`Only ${LISTING_MAX_PHOTOS} photos per property. ${overflow} not added.`);
    if (msgs.length) setNote(msgs.join(" "));
    if (!accepted.length) return;
    setUploads((u) => [...u, ...accepted]);
    // Three at a time keeps phones on slow networks responsive.
    const queue = [...accepted];
    await Promise.all(
      Array.from({ length: Math.min(3, queue.length) }, async () => {
        while (queue.length) await startPhoto(queue.shift() as Upload);
      }),
    );
  }

  function retry(u: Upload) {
    setUploads((list) => list.map((x) => (x.id === u.id ? { ...x, error: undefined, progress: 0 } : x)));
    void startPhoto({ ...u, error: undefined, progress: 0 });
  }

  function dismiss(u: Upload) {
    URL.revokeObjectURL(u.preview);
    setUploads((list) => list.filter((x) => x.id !== u.id));
  }

  function move(from: number, to: number) {
    if (to < 0 || to >= images.length || from === to) return;
    setImages((list) => {
      const next = [...list];
      const [item] = next.splice(from, 1);
      next.splice(to, 0, item);
      return next;
    });
  }

  async function addVideo(file: File | undefined) {
    if (!file) return;
    const problem = checkFile(file, "video");
    if (problem) {
      setVideoUpload({ name: file.name, progress: 0, error: problem, file });
      return;
    }
    setVideoUpload({ name: file.name, progress: 0, file });
    const res = await uploadFile(file, "video", (progress) => setVideoUpload((v) => (v ? { ...v, progress } : v)));
    if (res.ok) {
      setVideo(res.url);
      setVideoUpload(null);
    } else {
      setVideoUpload((v) => (v ? { ...v, error: res.error } : v));
    }
  }

  function addLink() {
    const url = link.trim();
    if (!/^https?:\/\//i.test(url)) {
      setNote("Paste a full link that starts with https://");
      return;
    }
    setImages((list) => [...list, url].slice(0, LISTING_MAX_PHOTOS));
    setLink("");
    setLinkOpen(false);
    setNote(null);
  }

  function onDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDropActive(false);
    if (e.dataTransfer.files?.length) void addPhotos(e.dataTransfer.files);
  }

  const isFileVideo = /^\/media\/listings\//.test(video) || /\.(mp4|webm|mov)(\?|$)/i.test(video);
  const total = images.length + uploads.length;

  return (
    <div className="space-y-6">
      <section className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h3 className="text-sm font-medium text-foreground">
              Photos <span className="ml-1 text-xs font-normal text-muted-foreground">optional</span>
            </h3>
            <p className="text-xs text-muted-foreground">
              JPG, PNG or WebP, up to {formatMb(LISTING_PHOTO_MAX_BYTES)} each, {LISTING_MAX_PHOTOS} photos max. The first
              photo is the cover on your website and in the list. Drag to reorder.
            </p>
          </div>
          <span className="tabular text-xs text-muted-foreground">
            {total}/{LISTING_MAX_PHOTOS}
          </span>
        </div>

        <input
          ref={photoInput}
          type="file"
          multiple
          accept={LISTING_PHOTO_ACCEPT}
          className="sr-only"
          aria-label="Choose photos"
          onChange={(e) => {
            void addPhotos(e.target.files);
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
          onDrop={onDrop}
          className={cn(
            "rounded-lg border border-dashed p-3 transition-colors",
            dropActive ? "border-primary bg-brand-soft" : "border-border",
          )}
        >
          {total === 0 ? (
            <div className="flex flex-col items-center gap-2 px-4 py-8 text-center">
              <ImagePlus className="h-7 w-7 text-muted-foreground" strokeWidth={1.5} aria-hidden />
              <p className="text-sm text-foreground">Drop photos here, or</p>
              <Button type="button" variant="outline" size="sm" onClick={() => photoInput.current?.click()}>
                Choose photos
              </Button>
              <p className="text-xs text-muted-foreground">You can pick many at once.</p>
            </div>
          ) : (
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {images.map((src, i) => (
                <li
                  key={`${src}-${i}`}
                  draggable
                  onDragStart={(e) => {
                    setDragIndex(i);
                    e.dataTransfer.effectAllowed = "move";
                  }}
                  onDragOver={(e) => {
                    if (dragIndex !== null) e.preventDefault();
                  }}
                  onDrop={(e) => {
                    if (dragIndex === null) return;
                    e.preventDefault();
                    e.stopPropagation();
                    move(dragIndex, i);
                    setDragIndex(null);
                  }}
                  onDragEnd={() => setDragIndex(null)}
                  className={cn(
                    "group relative overflow-hidden rounded-md border border-border bg-muted",
                    dragIndex === i && "opacity-50",
                  )}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={src} alt={`Photo ${i + 1}`} className="aspect-[4/3] w-full cursor-grab object-cover" />
                  {i === 0 ? (
                    <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-sm bg-card px-1.5 py-0.5 text-[11px] font-medium text-foreground shadow-xs">
                      <Star className="h-3 w-3 fill-current text-warning" aria-hidden /> Cover
                    </span>
                  ) : null}
                  <div className="flex items-center justify-between gap-1 border-t border-border bg-card px-1.5 py-1">
                    <div className="flex">
                      <IconBtn label="Move left" disabled={i === 0} onClick={() => move(i, i - 1)}>
                        <ArrowLeft />
                      </IconBtn>
                      <IconBtn label="Move right" disabled={i === images.length - 1} onClick={() => move(i, i + 1)}>
                        <ArrowRight />
                      </IconBtn>
                    </div>
                    <div className="flex">
                      {i !== 0 ? (
                        <IconBtn label="Make cover photo" onClick={() => move(i, 0)}>
                          <Star />
                        </IconBtn>
                      ) : null}
                      <IconBtn label="Remove photo" onClick={() => setImages((list) => list.filter((_, j) => j !== i))}>
                        <Trash2 />
                      </IconBtn>
                    </div>
                  </div>
                </li>
              ))}
              {uploads.map((u) => (
                <li key={u.id} className="relative overflow-hidden rounded-md border border-border bg-muted">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={u.preview} alt="" className={cn("aspect-[4/3] w-full object-cover", !u.error && "opacity-60")} />
                  <div className="space-y-1 border-t border-border bg-card px-2 py-1.5">
                    {u.error ? (
                      <>
                        <p className="truncate text-[11px] text-destructive" title={u.error}>
                          {u.error}
                        </p>
                        <div className="flex gap-1">
                          <IconBtn label="Try again" onClick={() => retry(u)}>
                            <RotateCcw />
                          </IconBtn>
                          <IconBtn label="Remove" onClick={() => dismiss(u)}>
                            <X />
                          </IconBtn>
                        </div>
                      </>
                    ) : (
                      <>
                        <p className="flex items-center gap-1 truncate text-[11px] text-muted-foreground">
                          <Loader2 className="h-3 w-3 animate-spin" aria-hidden /> Uploading {u.progress}%
                        </p>
                        <div className="h-1 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={u.progress} aria-valuemin={0} aria-valuemax={100} aria-label={`Uploading ${u.name}`}>
                          <div className="h-full bg-primary transition-[width]" style={{ width: `${u.progress}%` }} />
                        </div>
                      </>
                    )}
                  </div>
                </li>
              ))}
              {total < LISTING_MAX_PHOTOS ? (
                <li>
                  <button
                    type="button"
                    onClick={() => photoInput.current?.click()}
                    className="flex aspect-[4/3] h-full w-full flex-col items-center justify-center gap-1 rounded-md border border-dashed border-border text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <ImagePlus className="h-5 w-5" strokeWidth={1.5} aria-hidden />
                    Add photos
                  </button>
                </li>
              ) : null}
            </ul>
          )}
        </div>

        {linkOpen ? (
          <div className="flex gap-2">
            <Input
              autoFocus
              value={link}
              onChange={(e) => setLink(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addLink();
                }
              }}
              placeholder="https://… link to a photo"
              aria-label="Photo link"
            />
            <Button type="button" variant="outline" onClick={addLink}>
              Add
            </Button>
            <Button type="button" variant="ghost" onClick={() => setLinkOpen(false)}>
              Cancel
            </Button>
          </div>
        ) : (
          <Button type="button" variant="link" size="sm" className="h-auto px-0" onClick={() => setLinkOpen(true)}>
            <Link2 /> Add a photo from a link instead
          </Button>
        )}
        {note ? (
          <p className="text-xs text-destructive" role="alert">
            {note}
          </p>
        ) : null}
      </section>

      <section className="space-y-3">
        <div>
          <h3 className="text-sm font-medium text-foreground">
            Video <span className="ml-1 text-xs font-normal text-muted-foreground">optional</span>
          </h3>
          <p className="text-xs text-muted-foreground">
            One short walkthrough. MP4, WebM or MOV up to {formatMb(LISTING_VIDEO_MAX_BYTES)}. For a longer video, paste a
            YouTube link.
          </p>
        </div>
        <input
          ref={videoInput}
          type="file"
          accept={LISTING_VIDEO_ACCEPT}
          className="sr-only"
          aria-label="Choose video"
          onChange={(e) => {
            void addVideo(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        {videoUpload ? (
          <div className="flex items-center gap-3 rounded-lg border border-border p-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-md bg-muted text-muted-foreground">
              <Video className="h-5 w-5" aria-hidden />
            </span>
            <div className="min-w-0 flex-1 space-y-1">
              <p className="truncate text-sm text-foreground">{videoUpload.name}</p>
              {videoUpload.error ? (
                <p className="text-xs text-destructive">{videoUpload.error}</p>
              ) : (
                <div className="h-1 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={videoUpload.progress} aria-valuemin={0} aria-valuemax={100} aria-label="Video upload">
                  <div className="h-full bg-primary transition-[width]" style={{ width: `${videoUpload.progress}%` }} />
                </div>
              )}
            </div>
            {videoUpload.error ? (
              <>
                {checkFile(videoUpload.file, "video") ? null : (
                  <IconBtn label="Try again" onClick={() => void addVideo(videoUpload.file)}>
                    <RotateCcw />
                  </IconBtn>
                )}
                <IconBtn label="Remove" onClick={() => setVideoUpload(null)}>
                  <X />
                </IconBtn>
              </>
            ) : (
              <span className="tabular text-xs text-muted-foreground">{videoUpload.progress}%</span>
            )}
          </div>
        ) : video ? (
          <div className="flex flex-wrap items-start gap-3 rounded-lg border border-border p-3">
            {isFileVideo ? (
              <video src={video} controls preload="metadata" className="aspect-video w-full max-w-sm rounded-md bg-muted" />
            ) : (
              <a href={video} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate text-sm text-primary hover:underline">
                {video}
              </a>
            )}
            <div className="flex gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => videoInput.current?.click()}>
                Replace
              </Button>
              <Button type="button" variant="ghost" size="sm" onClick={() => setVideo("")}>
                <Trash2 /> Remove
              </Button>
            </div>
          </div>
        ) : videoLinkOpen ? (
          <div className="flex gap-2">
            <Input
              autoFocus
              value={videoLink}
              onChange={(e) => setVideoLink(e.target.value)}
              placeholder="https://youtube.com/…"
              aria-label="Video link"
            />
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                if (/^https?:\/\//i.test(videoLink.trim())) {
                  setVideo(videoLink.trim());
                  setVideoLink("");
                  setVideoLinkOpen(false);
                }
              }}
            >
              Add
            </Button>
            <Button type="button" variant="ghost" onClick={() => setVideoLinkOpen(false)}>
              Cancel
            </Button>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => videoInput.current?.click()}>
              <Video /> Upload video
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => setVideoLinkOpen(true)}>
              <Link2 /> Paste a video link
            </Button>
          </div>
        )}
      </section>
    </div>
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
