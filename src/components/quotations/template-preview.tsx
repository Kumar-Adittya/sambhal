"use client";

import { Eye } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { getQuotationTemplate, type QuotationTemplateId } from "@/lib/quotation";
import { cn } from "@/lib/utils";
import { QuotationDocument, type QuotationDocData } from "./quotation-document";
import { templateGuide, type QuotationLayout } from "./template-guide";

/**
 * Sample quote used only for template previews. Fictional buyer, phone and agency; amounts follow
 * real Gurugram (Haryana) norms for a ₹2.3 Cr under-construction 3BHK on Dwarka Expressway:
 * stamp duty 5% for a woman buyer (7% men, 6% joint), registration ₹50,000 (top slab, ₹90 L+),
 * brokerage 1% plus 18% GST, 12 months' advance maintenance at ₹4.50/sq ft, 10% at booking
 * including a ₹5 L token.
 */
function sampleFor(templateId: string): QuotationDocData {
  const t = getQuotationTemplate(templateId);
  const has = (k: string) => (t.fields as string[]).includes(k);
  const v = (k: string, n: number) => (has(k) ? n : 0);
  const listed = 23500000; // ₹2.35 Cr, ~₹11,900 per sq ft on 1,975 sq ft super area
  const negotiated = 23100000; // ₹2.31 Cr agreed
  const token = 500000;
  const brokerage = Math.round(negotiated * 0.01);
  const data: QuotationDocData = {
    quotation_number: "QT-SAMPLE-0042",
    template_id: templateId,
    status: "draft",
    recipient_name: "Priya Sharma",
    recipient_whatsapp: "+91 00000 10042",
    property_code: "ACR-201",
    property_title: "Vanya Heights 3BHK",
    property_locality: "Sector 109, Dwarka Expressway",
    property_city: "Gurugram",
    property_type: "Apartment",
    bhk: 3,
    area: 1975,
    area_unit: "sq ft",
    dealer_name: "Your agency",
    dealer_phone: "+91 00000 10000",
    property_price: listed,
    negotiated_price: negotiated,
    token_amount: v("token_amount", token),
    booking_amount: v("booking_amount", Math.round(negotiated * 0.1) - token),
    brokerage: v("brokerage", brokerage),
    registration_charges: v("registration_charges", 50000),
    stamp_duty: v("stamp_duty", Math.round(negotiated * 0.05)),
    maintenance: v("maintenance", Math.round(1975 * 4.5 * 12)),
    parking_charges: v("parking_charges", 350000),
    legal_charges: v("legal_charges", 25000),
    additional_charges: 0,
    taxes: v("taxes", has("brokerage") ? Math.round(brokerage * 0.18) : 0),
    discount: 0,
    total: 0,
    payment_terms: has("payment_terms") ? t.defaultPaymentTerms : null,
    validity_date: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
    possession_timeline: has("possession_timeline") ? "December 2027 (under construction)" : null,
    special_instructions: has("special_instructions")
      ? "Tower A, 14th floor, park-facing. Construction-linked plan: 10% at booking, the rest in stages."
      : null,
    terms: t.defaultTerms,
    include_visit_invite: templateId === "visit_ready",
    created_at: new Date().toISOString(),
  };
  data.total =
    negotiated +
    data.brokerage +
    data.registration_charges +
    Number(data.stamp_duty || 0) +
    data.maintenance +
    Number(data.parking_charges || 0) +
    Number(data.legal_charges || 0) +
    data.additional_charges +
    data.taxes -
    data.discount;
  return data;
}

/**
 * Small wireframe of each template's structure, drawn in neutral tokens. It shows the shape of
 * the document (what comes first, what is big), not a colour theme.
 */
export function QuotationTemplateMiniPreview({ templateId }: { templateId: string }) {
  const layout = templateGuide(templateId).layout;
  return (
    <div className="h-24 overflow-hidden rounded-md border border-border bg-background p-2.5" aria-hidden>
      <Wire layout={layout} />
    </div>
  );
}

function Bar({ w, h = "h-1.5", tone = "muted", className }: { w: string; h?: string; tone?: "muted" | "ink" | "primary"; className?: string }) {
  return (
    <div
      className={cn(
        "rounded-[2px]",
        h,
        w,
        tone === "ink" ? "bg-muted-foreground" : tone === "primary" ? "bg-primary" : "bg-border",
        className,
      )}
    />
  );
}

function Wire({ layout }: { layout: QuotationLayout }) {
  if (layout === "estimate") {
    return (
      <div className="space-y-2">
        <Bar w="w-1/3" />
        <Bar w="w-1/2" h="h-4" tone="ink" />
        <div className="space-y-1 pt-1">
          <Bar w="w-full" />
          <Bar w="w-full" />
        </div>
      </div>
    );
  }
  if (layout === "visit") {
    return (
      <div className="space-y-1.5">
        <Bar w="w-2/3" h="h-2" tone="ink" />
        <div className="rounded-sm border border-primary bg-brand-soft p-1.5">
          <Bar w="w-1/2" tone="primary" />
        </div>
        <Bar w="w-full" />
        <Bar w="w-3/4" />
      </div>
    );
  }
  if (layout === "formal") {
    return (
      <div className="space-y-1.5">
        <div className="flex justify-between border-b border-muted-foreground pb-1">
          <Bar w="w-1/3" h="h-2" tone="ink" />
          <Bar w="w-1/5" />
        </div>
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="flex gap-1.5">
            <Bar w="w-2" />
            <Bar w="flex-1" />
            <Bar w="w-1/5" />
          </div>
        ))}
      </div>
    );
  }
  if (layout === "offer") {
    return (
      <div className="space-y-1.5">
        <div className="grid grid-cols-3 gap-1">
          <Bar w="w-full" h="h-3" />
          <Bar w="w-full" h="h-3" tone="ink" />
          <Bar w="w-full" h="h-3" />
        </div>
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex items-center gap-1.5">
            <span className="h-2 w-2 shrink-0 rounded-full border border-primary" />
            <Bar w="flex-1" />
          </div>
        ))}
      </div>
    );
  }
  return (
    <div className="-m-2.5 h-[calc(100%+1.25rem)]">
      <div className="space-y-1.5 bg-muted p-2.5">
        <Bar w="w-3/4" h="h-3" tone="ink" />
        <div className="grid grid-cols-4 gap-1">
          <Bar w="w-full" />
          <Bar w="w-full" />
          <Bar w="w-full" />
          <Bar w="w-full" />
        </div>
      </div>
      <div className="space-y-1 p-2.5">
        <Bar w="w-1/3" h="h-2.5" tone="ink" />
        <Bar w="w-full" />
      </div>
    </div>
  );
}

export function QuotationTemplatePreviewButton({
  templateId,
  onPreview,
}: {
  templateId: string;
  onPreview: (id: QuotationTemplateId | string) => void;
}) {
  const g = templateGuide(templateId);
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      aria-label={`Preview ${g.short}`}
      onClick={(e) => {
        e.stopPropagation();
        onPreview(templateId);
      }}
      className="h-7 px-2 text-muted-foreground hover:text-foreground"
    >
      <Eye /> Preview
    </Button>
  );
}

export function QuotationTemplatePreviewModal({
  templateId,
  onClose,
  onUse,
}: {
  templateId: string;
  onClose: () => void;
  onUse: () => void;
}) {
  const g = templateGuide(templateId);
  return (
    <Dialog open onOpenChange={(open) => (open ? null : onClose())}>
      <DialogContent wide className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{g.short}</DialogTitle>
          <p className="mt-0.5 text-sm text-muted-foreground">{g.bestFor}. Shown with sample details.</p>
        </DialogHeader>
        <DialogBody className="bg-muted">
          <QuotationDocument data={sampleFor(templateId)} />
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Keep browsing
          </Button>
          <Button type="button" onClick={onUse}>
            Use this template
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
