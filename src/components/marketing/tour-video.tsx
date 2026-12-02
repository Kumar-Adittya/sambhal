"use client";

import { useEffect, useId, useRef, useState } from "react";
import { PRODUCT_TOUR } from "./site-config";

type Props = {
  className?: string;
  /** Accessible name when the visible content isn't a good one on its own. */
  ariaLabel?: string;
  children: React.ReactNode;
};

/**
 * "Watch the product tour" trigger. The video element is only rendered
 * once the dialog opens, so nothing is downloaded until someone asks for it.
 * Uses the native <dialog> for focus handling and Escape to close.
 */
export function TourVideoButton({ className, children, ariaLabel }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const titleId = useId();

  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)} aria-haspopup="dialog" aria-label={ariaLabel}>
        {children}
      </button>
      <dialog
        ref={dialogRef}
        className="mk-dialog"
        aria-labelledby={titleId}
        onClose={() => setOpen(false)}
        onClick={(e) => {
          // click on the backdrop closes
          if (e.target === e.currentTarget) setOpen(false);
        }}
      >
        <div className="flex items-center justify-between gap-4 border-b border-[#eeeef0] px-5 py-3">
          <div>
            <h2 id={titleId} className="text-[1.2rem] leading-tight">
              Sambhaal product tour
            </h2>
            <p className="text-[0.82rem] text-[var(--mk-soft)]">
              How Sambhaal works, in {PRODUCT_TOUR.duration}.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="mk-btn mk-btn-quiet mk-btn-sm"
            aria-label="Close product tour"
          >
            Close
          </button>
        </div>
        {open && (
          <video
            className="block aspect-video w-full bg-[#f4f4f5]"
            src={PRODUCT_TOUR.src}
            poster={PRODUCT_TOUR.poster}
            controls
            autoPlay
            playsInline
            preload="metadata"
          >
            <track kind="captions" src={PRODUCT_TOUR.captions} srcLang="en" label="English" />
            <p className="p-5">
              Your browser can&apos;t play this video.{" "}
              <a className="mk-link" href={PRODUCT_TOUR.src}>
                Download the product tour
              </a>
              .
            </p>
          </video>
        )}
      </dialog>
    </>
  );
}
