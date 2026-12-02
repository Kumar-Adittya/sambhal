"use client";

import { useState } from "react";
import { CalendarDays, FileText, MessageCircle, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn, isFictionalPhone, whatsappLink } from "@/lib/utils";
import { CallbackForm, EnquiryForm, SiteVisitForm } from "./lead-forms";

type CtaSource =
  | "cta_whatsapp"
  | "cta_site_visit"
  | "cta_callback"
  | "cta_quotation";

async function trackCta(payload: {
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
  const secondary = stack ? "h-10 px-2 text-[13px]" : "";

  const waMessage = listingTitle
    ? `Hi ${businessName}, I'm interested in ${listingTitle}. Can we chat?`
    : `Hi ${businessName}, I'd like to discuss available properties.`;

  return (
    <div className={className}>
      <div className={stack ? "grid grid-cols-2 gap-2" : "grid gap-2 sm:grid-cols-2 lg:grid-cols-4"}>
        <Button
          type="button"
          className={cn("h-11 bg-[#25D366] text-white hover:opacity-90", secondary)}
          disabled={isFictionalPhone(phone)}
          title={isFictionalPhone(phone) ? "WhatsApp is off on this demo site" : undefined}
          onClick={async () => {
            await trackCta({ accountId, slug, source: "cta_whatsapp", listingId, path });
            window.open(whatsappLink(phone, waMessage), "_blank", "noopener,noreferrer");
          }}
        >
          <MessageCircle className="h-4 w-4" />
          Chat WhatsApp
        </Button>
        <Button
          type="button"
          variant="outline"
          className={cn(
            "h-11 text-[var(--ms-ink)]",
            stack ? secondary : "border-[var(--ms-accent)]",
          )}
          onClick={async () => {
            await trackCta({ accountId, slug, source: "cta_site_visit", listingId, path });
            setOpen("visit");
          }}
        >
          <CalendarDays className="h-4 w-4" />
          Schedule Site Visit
        </Button>
        <Button
          type="button"
          variant="outline"
          className={cn("h-11", secondary)}
          onClick={async () => {
            await trackCta({ accountId, slug, source: "cta_callback", listingId, path });
            setOpen("callback");
          }}
        >
          <Phone className="h-4 w-4" />
          Request Callback
        </Button>
        <Button
          type="button"
          variant={stack ? "outline" : undefined}
          className={cn(
            "h-11",
            stack ? cn(secondary, "text-[var(--ms-ink)]") : "bg-[var(--ms-primary)] text-white hover:opacity-90",
          )}
          onClick={async () => {
            await trackCta({ accountId, slug, source: "cta_quotation", listingId, path });
            setOpen("quote");
          }}
        >
          <FileText className="h-4 w-4" />
          Get Quotation
        </Button>
      </div>

      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-4 sm:items-center">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl bg-white p-5 shadow-xl">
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
