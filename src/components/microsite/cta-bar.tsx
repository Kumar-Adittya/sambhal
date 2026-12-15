"use client";

import { useState } from "react";
import { CalendarDays, FileText, MessageCircle, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn, isFictionalPhone, whatsappLink } from "@/lib/utils";
import { CallbackForm, EnquiryForm, SiteVisitForm } from "./lead-forms";

export type CtaSource =
  | "cta_whatsapp"
  | "cta_site_visit"
  | "cta_callback"
  | "cta_quotation";

export async function trackCta(payload: {
  accountId: string;
  slug: string;
  source: CtaSource;
  listingId?: string | null;
  path?: string;
}) {
  try {
    await fetch("/api/cta", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        accountId: payload.accountId,
        slug: payload.slug,
        source: payload.source,
        listingId: payload.listingId,
        path: payload.path,
      }),
    });
  } catch {
    /* tracking should never block UX */
  }
}

export function CtaBar({
  accountId,
  slug,
  phone,
  businessName,
  listingId,
  listingTitle,
  className,
  layout = "row",
}: {
  accountId: string;
  slug: string;
  phone: string;
  businessName: string;
  listingId?: string | null;
  listingTitle?: string;
  className?: string;
  /** "row" (default) is the wide 4-up bar; "stack" is a compact 2x2 grid for narrow sidebars. */
  layout?: "row" | "stack";
}) {
  const [open, setOpen] = useState<"visit" | "callback" | "quote" | null>(null);
  const path = typeof window !== "undefined" ? window.location.pathname : `/site/${slug}`;

  const stack = layout === "stack";
  const btn = stack
    ? "h-auto min-h-11 w-full min-w-0 px-3 py-2.5 text-[12px] leading-snug whitespace-normal"
    : "h-auto min-h-11 w-full min-w-0 px-3.5 py-2.5 text-[13px] leading-snug whitespace-normal sm:px-4";

  const waMessage = listingTitle
    ? `Hi ${businessName}, I'm interested in ${listingTitle}. Can we chat?`
    : `Hi ${businessName}, I'd like to discuss available properties.`;

  return (
    <div className={className}>
      <div className={stack ? "grid grid-cols-2 gap-3" : "grid grid-cols-1 gap-3 sm:grid-cols-2"}>
        <Button
          type="button"
          className={cn("bg-[#25D366] text-white hover:opacity-90", btn)}
          disabled={isFictionalPhone(phone) || !whatsappLink(phone, waMessage)}
          title={
            isFictionalPhone(phone)
              ? "WhatsApp is not available for this number"
              : !phone?.trim()
                ? "WhatsApp number is not configured"
                : undefined
          }
          onClick={async () => {
            const href = whatsappLink(phone, waMessage);
            if (!href) return;
            await trackCta({ accountId, slug, source: "cta_whatsapp", listingId, path });
            window.open(href, "_blank", "noopener,noreferrer");
          }}
        >
          <MessageCircle className="h-4 w-4 shrink-0" />
          Chat WhatsApp
        </Button>
        <Button
          type="button"
          variant="outline"
          className={cn(
            "bg-white text-[var(--ms-ink)]",
            stack ? btn : cn(btn, "border-[var(--ms-accent)]"),
          )}
          onClick={async () => {
            await trackCta({ accountId, slug, source: "cta_site_visit", listingId, path });
            setOpen("visit");
          }}
        >
          <CalendarDays className="h-4 w-4 shrink-0" />
          Schedule Site Visit
        </Button>
        <Button
          type="button"
          variant="outline"
          className={cn("bg-white text-[var(--ms-ink)]", btn)}
          onClick={async () => {
            await trackCta({ accountId, slug, source: "cta_callback", listingId, path });
            setOpen("callback");
          }}
        >
          <Phone className="h-4 w-4 shrink-0" />
          Request Callback
        </Button>
        <Button
          type="button"
          variant={stack ? "outline" : undefined}
          className={cn(
            btn,
            stack
              ? "bg-white text-[var(--ms-ink)]"
              : "border border-white/40 bg-[var(--ms-primary)] text-white hover:opacity-90",
          )}
          onClick={async () => {
            await trackCta({ accountId, slug, source: "cta_quotation", listingId, path });
            setOpen("quote");
          }}
        >
          <FileText className="h-4 w-4 shrink-0" />
          Get Quotation
        </Button>
      </div>

      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-4 sm:items-center">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl bg-white p-5 text-[var(--ms-ink)] shadow-xl">
            <div className="mb-4 flex items-center justify-between gap-3">
              <h3 className="font-display text-xl text-[var(--ms-ink)]">
                {open === "visit" && "Schedule a site visit"}
                {open === "callback" && "Request a callback"}
                {open === "quote" && "Request a quotation"}
              </h3>
              <button
                type="button"
                className="rounded-md px-2 py-1 text-sm text-[var(--muted-foreground)] hover:bg-[var(--muted)]"
                onClick={() => setOpen(null)}
              >
                Close
              </button>
            </div>
            {open === "visit" && (
              <SiteVisitForm
                accountId={accountId}
                slug={slug}
                listingId={listingId}
                onDone={() => setOpen(null)}
              />
            )}
            {open === "callback" && (
              <CallbackForm
                accountId={accountId}
                slug={slug}
                listingId={listingId}
                onDone={() => setOpen(null)}
              />
            )}
            {open === "quote" && (
              <EnquiryForm
                accountId={accountId}
                slug={slug}
                listingId={listingId}
                source="quotation"
                intentDefault="buy"
                submitLabel="Request quotation"
                onDone={() => setOpen(null)}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
