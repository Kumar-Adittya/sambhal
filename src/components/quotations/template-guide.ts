/**
 * Presentation-only guide for the five standard quotation templates.
 *
 * The template catalogue (ids, field lists, default terms) lives in src/lib/quotation.ts and is
 * not changed here. This file only says what each template is *for* and how its document is laid
 * out, in plain words a property dealer would use, so the picker and the generated quotation can
 * differ in structure rather than in colour.
 */
export type QuotationLayout = "estimate" | "visit" | "formal" | "offer" | "proposal";

export type QuotationTemplateGuide = {
  id: string;
  /** Short, everyday name for the picker. The full template name still prints on the document. */
  short: string;
  /** One line: when a dealer should pick this. */
  bestFor: string;
  /** What the document leads with, in order. Shown on the picker card. */
  structure: string[];
  layout: QuotationLayout;
};

export const QUOTATION_TEMPLATE_GUIDE: Record<string, QuotationTemplateGuide> = {
  simple: {
    id: "simple",
    short: "Quick estimate",
    bestFor: "First enquiry, when the buyer only wants a ballpark",
    structure: ["One estimated total", "Short price breakdown", "Non-binding note"],
    layout: "estimate",
  },
  visit_ready: {
    id: "visit_ready",
    short: "Site visit invite",
    bestFor: "Before a visit, to get the buyer to come and see it",
    structure: ["Visit invite", "Property at a glance", "Price summary"],
    layout: "visit",
  },
  professional: {
    id: "professional",
    short: "Formal quotation",
    bestFor: "Serious buyers who want every charge in writing",
    structure: ["Letterhead and quote details", "Itemised cost table", "Payment terms and T&C"],
    layout: "formal",
  },
  buy_offer: {
    id: "buy_offer",
    short: "Buy offer",
    bestFor: "Buyer is ready to book, with token and booking amounts",
    structure: ["Offer vs listed price", "Payment schedule", "Acceptance and signatures"],
    layout: "offer",
  },
  luxury: {
    id: "luxury",
    short: "Premium proposal",
    bestFor: "High-value homes where the property itself sells the deal",
    structure: ["Property cover and highlights", "Possession timeline", "Investment summary"],
    layout: "proposal",
  },
};

/** Picker order follows how a deal moves: first enquiry → visit → formal quote → offer. Premium last. */
export const QUOTATION_TEMPLATE_ORDER = ["simple", "visit_ready", "professional", "buy_offer", "luxury"];

export function templateGuide(id: string): QuotationTemplateGuide {
  return QUOTATION_TEMPLATE_GUIDE[id] || QUOTATION_TEMPLATE_GUIDE.professional;
}

export function sortTemplates<T extends { id: string }>(list: T[]): T[] {
  const rank = (id: string) => {
    const i = QUOTATION_TEMPLATE_ORDER.indexOf(id);
    return i === -1 ? QUOTATION_TEMPLATE_ORDER.length : i;
  };
  return [...list].sort((a, b) => rank(a.id) - rank(b.id));
}

/** Plain-language status labels and badge tones for quotations. */
export const QUOTATION_STATUS: Record<string, { label: string; tone: string; help: string }> = {
  draft: { label: "Draft", tone: "default", help: "Only you can see it" },
  sent: { label: "Sent", tone: "brand", help: "Shared with the buyer" },
  viewed: { label: "Seen by buyer", tone: "brand", help: "Buyer has opened it" },
  accepted: { label: "Accepted", tone: "success", help: "Buyer agreed to the price" },
  rejected: { label: "Not accepted", tone: "danger", help: "Buyer said no" },
  expired: { label: "Expired", tone: "warning", help: "Validity date has passed" },
  revised: { label: "Revised", tone: "default", help: "Replaced by a newer quote" },
};

export const QUOTATION_STATUS_ORDER = ["draft", "sent", "viewed", "accepted", "rejected", "expired", "revised"];

export function quotationStatus(status: string) {
  return QUOTATION_STATUS[status] || { label: status, tone: "default", help: "" };
}
