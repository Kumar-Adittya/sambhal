"use client";

import { useEffect, useRef, useState } from "react";
import { CalendarDays, MessageCircle, Phone, PhoneCall, X } from "lucide-react";
import { cn, isFictionalPhone, whatsappLink } from "@/lib/utils";
import { trackCta } from "../cta-bar";
import { CallbackForm, SiteVisitForm } from "../lead-forms";
import { displayPhone, telHref } from "../site-model";

type Look = "editorial" | "exchange" | "partner";

/**
 * Primary contact actions for the public site: call, WhatsApp, book a visit, request a callback.
 * Visit and callback open the same lead forms as before (same API, same sources).
 */
export function ContactActions({
  accountId,
  slug,
  phone,
  whatsapp,
  businessName,
  look,
  tone = "light",
  show = ["visit", "whatsapp", "call", "callback"],
  className,
}: {
  accountId: string;
  slug: string;
  phone: string;
  whatsapp: string;
  businessName: string;
  look: Look;
  tone?: "light" | "dark";
  show?: ("visit" | "whatsapp" | "call" | "callback")[];
  className?: string;
}) {
  const [open, setOpen] = useState<"visit" | "callback" | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const waHref = !isFictionalPhone(whatsapp) ? whatsappLink(whatsapp, `Hi ${businessName}, I'd like to discuss available properties.`) : "";
  const callHref = !isFictionalPhone(phone) ? telHref(phone) : "";
  const path = typeof window !== "undefined" ? window.location.pathname : `/site/${slug}`;

  useEffect(() => {
    if (!open) return;
    dialogRef.current?.querySelector<HTMLElement>("input, button")?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const round = look === "partner" ? "rounded-full" : look === "exchange" ? "rounded-md" : "rounded-none";
  const primary = cn(
    "inline-flex h-12 items-center justify-center gap-2 px-6 text-base font-semibold transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ms-primary)] focus-visible:ring-offset-2",
    round,
    "bg-[var(--ms-primary)] text-[var(--ms-on-primary)]",
  );
  const secondary = cn(
    "inline-flex h-12 items-center justify-center gap-2 border px-5 text-base font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ms-primary)] focus-visible:ring-offset-2",
    round,
    tone === "dark"
      ? "border-white/40 text-white hover:bg-white/10"
      : "border-[var(--ms-line)] bg-[var(--ms-surface)] text-[var(--ms-ink)] hover:border-[var(--ms-ink)]",
  );

  return (
    <div className={cn("flex flex-wrap gap-3", className)}>
      {show.map((a) => {
        if (a === "visit")
          return (
            <button
              key={a}
              type="button"
              className={primary}
              onClick={() => {
                void trackCta({ accountId, slug, source: "cta_site_visit", path });
                setOpen("visit");
              }}
            >
              <CalendarDays className="h-4 w-4" aria-hidden />
              Book a site visit
            </button>
          );
        if (a === "whatsapp")
          return waHref ? (
            <a
              key={a}
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              className={secondary}
              onClick={() => void trackCta({ accountId, slug, source: "cta_whatsapp", path })}
            >
              <MessageCircle className="h-4 w-4" aria-hidden />
              WhatsApp
            </a>
          ) : null;
        if (a === "call")
          return callHref ? (
            <a key={a} href={callHref} className={secondary}>
              <Phone className="h-4 w-4" aria-hidden />
              {displayPhone(phone)}
            </a>
          ) : phone ? (
            <span key={a} className={cn(secondary, "cursor-default hover:border-[var(--ms-line)]")}>
              <Phone className="h-4 w-4" aria-hidden />
              {displayPhone(phone)}
            </span>
          ) : null;
        return (
          <button
            key={a}
            type="button"
            className={secondary}
            onClick={() => {
              void trackCta({ accountId, slug, source: "cta_callback", path });
              setOpen("callback");
            }}
          >
            <PhoneCall className="h-4 w-4" aria-hidden />
            Request a callback
          </button>
        );
      })}

      {open ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 sm:items-center"
          onClick={(e) => e.target === e.currentTarget && setOpen(null)}
        >
          <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="ms-contact-dialog"
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl bg-white p-6 text-[var(--ms-ink)] shadow-xl"
          >
            <div className="mb-5 flex items-start justify-between gap-3">
              <div>
                <h3 id="ms-contact-dialog" className="font-display text-2xl text-[var(--ms-ink)]">
                  {open === "visit" ? "Book a site visit" : "Request a callback"}
                </h3>
                <p className="mt-1 text-sm text-[var(--ms-muted)]">{businessName} will confirm with you directly.</p>
              </div>
              <button
                type="button"
                className="rounded-md p-2 text-[var(--ms-muted)] hover:bg-[var(--ms-soft)]"
                onClick={() => setOpen(null)}
                aria-label="Close"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {open === "visit" ? (
              <SiteVisitForm accountId={accountId} slug={slug} onDone={() => setOpen(null)} />
            ) : (
              <CallbackForm accountId={accountId} slug={slug} onDone={() => setOpen(null)} />
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
