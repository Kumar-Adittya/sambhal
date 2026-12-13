"use client";

import Image from "next/image";
import { useCallback, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Images, X } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Property photo gallery: an adaptive mosaic on desktop (1, 2, 3 or 5 tiles,
 * so there are never empty placeholders), a swipeable strip on mobile, and a
 * full-screen viewer. Presentation only.
 */
export function PropertyGallery({ images, title }: { images: string[]; title: string }) {
  const [open, setOpen] = useState<number | null>(null);
  const count = images.length;

  const close = useCallback(() => setOpen(null), []);
  const step = useCallback(
    (dir: 1 | -1) => setOpen((i) => (i === null ? i : (i + dir + count) % count)),
    [count],
  );

  useEffect(() => {
    if (open === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      if (e.key === "ArrowRight") step(1);
      if (e.key === "ArrowLeft") step(-1);
    };
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, close, step]);

  // Desktop mosaic: hero + up to 4 thumbs, but only layouts that fill cleanly.
  const thumbs = count >= 5 ? images.slice(1, 5) : count >= 3 ? images.slice(1, 3) : count === 2 ? images.slice(1, 2) : [];
  const hidden = count - 1 - thumbs.length;

  const tile =
    "group relative block h-full w-full overflow-hidden bg-[var(--muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ms-primary)] focus-visible:ring-offset-2";
  const img = "object-cover transition duration-500 group-hover:scale-[1.02]";

  if (count === 0) {
    return (
      <div className="flex aspect-[16/10] items-center justify-center rounded-2xl border border-dashed border-[var(--border)] bg-[var(--muted)] text-sm text-[var(--muted-foreground)]">
        Photos will appear here once uploaded for this property
      </div>
    );
  }

  return (
    <>
      {/* Mobile: edge-to-edge swipe strip */}
      <div className="relative -mx-4 md:hidden">
        <div className="flex snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {images.map((src, i) => (
            <button
              key={src + i}
              type="button"
              onClick={() => setOpen(i)}
              className="relative aspect-[4/3] w-full shrink-0 snap-center bg-[var(--muted)]"
              aria-label={`Open photo ${i + 1} of ${count}`}
            >
              <Image
                src={src}
                alt={i === 0 ? title : ""}
                fill
                priority={i === 0}
                className="object-cover"
                sizes="100vw"
              />
            </button>
          ))}
        </div>
        {count > 1 && (
          <span className="pointer-events-none absolute bottom-3 right-4 inline-flex items-center gap-1.5 rounded-full bg-black/60 px-2.5 py-1 text-xs font-medium text-white backdrop-blur">
            <Images className="h-3.5 w-3.5" aria-hidden />
            {count} photos · swipe
          </span>
        )}
      </div>

      {/* Desktop: adaptive mosaic */}
      <div
        className={cn(
          "hidden gap-2 overflow-hidden rounded-2xl md:grid",
          count === 1 && "h-[460px] grid-cols-1",
          count === 2 && "h-[420px] grid-cols-2",
          count >= 3 && count < 5 && "h-[460px] grid-cols-[1.6fr_1fr] grid-rows-2",
          count >= 5 && "h-[480px] grid-cols-[2fr_1fr_1fr] grid-rows-2",
        )}
      >
        <button
          type="button"
          onClick={() => setOpen(0)}
          className={cn(tile, count >= 3 && "row-span-2")}
          aria-label={`Open photo 1 of ${count}`}
        >
          <Image src={images[0]} alt={title} fill priority className={img} sizes="(max-width:1200px) 66vw, 760px" />
        </button>
        {thumbs.map((src, i) => {
          const index = i + 1;
          const isLast = i === thumbs.length - 1;
          return (
            <button
              key={src + index}
              type="button"
              onClick={() => setOpen(index)}
              className={tile}
              aria-label={`Open photo ${index + 1} of ${count}`}
            >
              <Image src={src} alt="" fill className={img} sizes="(max-width:1200px) 33vw, 380px" />
              {isLast && hidden > 0 && (
                <span className="absolute inset-0 flex items-center justify-center bg-black/45 text-sm font-medium text-white">
                  +{hidden} more
                </span>
              )}
            </button>
          );
        })}
      </div>
      {count > 1 && (
        <div className="mt-3 hidden justify-end md:flex">
          <button
            type="button"
            onClick={() => setOpen(0)}
            className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-sm text-[var(--muted-foreground)] transition hover:bg-[var(--muted)] hover:text-[var(--ms-ink)]"
          >
            <Images className="h-4 w-4" aria-hidden />
            View all {count} photos
          </button>
        </div>
      )}

      {open !== null && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${title} photos`}
          className="fixed inset-0 z-[60] flex flex-col bg-black/95 text-white"
          onClick={close}
        >
          <div className="flex items-center justify-between px-4 py-3 text-sm">
            <span className="tabular-nums text-white/70">
              {open + 1} / {count}
            </span>
            <button
              type="button"
              onClick={close}
              className="rounded-full p-2 text-white/80 transition hover:bg-white/10 hover:text-white"
              aria-label="Close photos"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <div className="relative flex-1" onClick={(e) => e.stopPropagation()}>
            <Image src={images[open]} alt="" fill className="object-contain" sizes="100vw" />
            {count > 1 && (
              <>
                <button
                  type="button"
                  onClick={() => step(-1)}
                  className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full bg-white/10 p-2.5 backdrop-blur transition hover:bg-white/20"
                  aria-label="Previous photo"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={() => step(1)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full bg-white/10 p-2.5 backdrop-blur transition hover:bg-white/20"
                  aria-label="Next photo"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              </>
            )}
          </div>
          <div className="h-6" />
        </div>
      )}
    </>
  );
}
