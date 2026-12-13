import { formatDate, formatInr } from "./utils";

export type QuotationTemplateId =
  | "professional"
  | "luxury"
  | "simple"
  | "visit_ready"
  | "buy_offer";

export type QuotationFieldKey =
  | "property_price"
  | "negotiated_price"
  | "token_amount"
  | "booking_amount"
  | "brokerage"
  | "registration_charges"
  | "stamp_duty"
  | "maintenance"
  | "parking_charges"
  | "legal_charges"
  | "additional_charges"
  | "taxes"
  | "discount"
  | "payment_terms"
  | "validity_date"
  | "possession_timeline"
  | "special_instructions"
  | "terms"
  | "dealer_notes"
  | "include_visit_invite";

export const QUOTATION_FIELD_LABELS: Record<QuotationFieldKey, string> = {
  property_price: "Listed property price",
  negotiated_price: "Negotiated / offered price",
  token_amount: "Token amount",
  booking_amount: "Booking amount",
  brokerage: "Brokerage",
  registration_charges: "Registration charges",
  stamp_duty: "Stamp duty",
  maintenance: "Maintenance (advance)",
  parking_charges: "Parking charges",
  legal_charges: "Legal / documentation",
  additional_charges: "Additional charges",
  taxes: "GST / taxes",
  discount: "Discount",
  payment_terms: "Payment terms",
  validity_date: "Validity date",
  possession_timeline: "Possession / handover timeline",
  special_instructions: "Special instructions",
  terms: "Terms & conditions",
  dealer_notes: "Internal dealer notes",
  include_visit_invite: "Include site-visit invite",
};

export type QuotationTemplateTheme = {
  accent: string;
  accentSoft: string;
  ink: string;
  paper: string;
  headingFont: string;
  mood: string;
  layout: "formal" | "editorial" | "minimal" | "invite" | "offer";
};

export const STANDARD_QUOTATION_TEMPLATES: {
  id: QuotationTemplateId;
  name: string;
  description: string;
  fields: QuotationFieldKey[];
  defaultTerms: string;
  defaultPaymentTerms: string;
  theme: QuotationTemplateTheme;
}[] = [
  {
    id: "professional",
    name: "Professional Property Quotation",
    description: "Full formal quotation for agencies and serious buyers.",
    theme: {
      accent: "#0F3D2E",
      accentSoft: "#E7F0EB",
      ink: "#1A1F1C",
      paper: "#FFFFFF",
      headingFont: "Georgia, serif",
      mood: "Clean agency letterhead with structured commercials",
      layout: "formal",
    },
    fields: [
      "property_price",
      "negotiated_price",
      "brokerage",
      "registration_charges",
      "maintenance",
      "additional_charges",
      "taxes",
      "discount",
      "payment_terms",
      "validity_date",
      "special_instructions",
      "terms",
    ],
    defaultPaymentTerms: "30% on booking, balance on possession / registry",
    defaultTerms:
      "This quotation is subject to property availability and final verification of title documents. Prices are indicative and may change without prior notice.",
  },
  {
    id: "luxury",
    name: "Premium Luxury Property Proposal",
    description: "Elegant proposal covering parking, legal and stamp duty.",
    theme: {
      accent: "#6B4F2A",
      accentSoft: "#F4EBDD",
      ink: "#2A2118",
      paper: "#FFFBF5",
      headingFont: "Palatino, 'Times New Roman', serif",
      mood: "Warm editorial proposal with premium spacing",
      layout: "editorial",
    },
    fields: [
      "property_price",
      "negotiated_price",
      "token_amount",
      "booking_amount",
      "brokerage",
      "registration_charges",
      "stamp_duty",
      "parking_charges",
      "legal_charges",
      "maintenance",
      "taxes",
      "discount",
      "payment_terms",
      "validity_date",
      "possession_timeline",
      "special_instructions",
      "terms",
    ],
    defaultPaymentTerms: "Token on acceptance → booking within 7 days → balance as per builder / seller schedule",
    defaultTerms:
      "Premium inventory is subject to exclusive allocation. All statutory charges are estimated and payable as per actual demand.",
  },
  {
    id: "simple",
    name: "Simple Property Price Estimate",
    description: "Fast estimate sheet for early-stage interest.",
    theme: {
      accent: "#1F4E79",
      accentSoft: "#E8F1F8",
      ink: "#1C2430",
      paper: "#FFFFFF",
      headingFont: "system-ui, sans-serif",
      mood: "Lightweight estimate card — price first, less clutter",
      layout: "minimal",
    },
    fields: [
      "property_price",
      "negotiated_price",
      "discount",
      "taxes",
      "validity_date",
      "terms",
    ],
    defaultPaymentTerms: "To be discussed after site visit",
    defaultTerms: "This is a non-binding price estimate for discussion purposes only.",
  },
  {
    id: "visit_ready",
    name: "Site Visit Quotation",
    description: "Quote plus WhatsApp-ready invite to schedule a site visit.",
    theme: {
      accent: "#0B6E4F",
      accentSoft: "#E4F6EF",
      ink: "#14231C",
      paper: "#FFFFFF",
      headingFont: "system-ui, sans-serif",
      mood: "Friendly visit invite with soft quote summary",
      layout: "invite",
    },
    fields: [
      "property_price",
      "negotiated_price",
      "brokerage",
      "taxes",
      "discount",
      "validity_date",
      "special_instructions",
      "include_visit_invite",
      "terms",
    ],
    defaultPaymentTerms: "Shared after successful site visit",
    defaultTerms: "Visit slots are subject to owner / society availability.",
  },
  {
    id: "buy_offer",
    name: "Buy Offer Quotation",
    description: "Complete buy offer with token, booking and payment schedule.",
    theme: {
      accent: "#8B1E3F",
      accentSoft: "#F8E8EE",
      ink: "#241018",
      paper: "#FFFCFC",
      headingFont: "Georgia, serif",
      mood: "Decisive buy-offer sheet with token and booking emphasis",
      layout: "offer",
    },
    fields: [
      "property_price",
      "negotiated_price",
      "token_amount",
      "booking_amount",
      "brokerage",
      "registration_charges",
      "stamp_duty",
      "legal_charges",
      "maintenance",
      "additional_charges",
      "taxes",
      "discount",
      "payment_terms",
      "validity_date",
      "possession_timeline",
      "special_instructions",
      "terms",
    ],
    defaultPaymentTerms: "Token today → booking within 72 hours → remaining as per agreement to sell",
    defaultTerms:
      "Acceptance of this offer is confirmed only after token realisation and signed agreement to sell.",
  },
];

export function getQuotationTemplate(id: string) {
  return (
    STANDARD_QUOTATION_TEMPLATES.find((t) => t.id === id) ||
    STANDARD_QUOTATION_TEMPLATES[0]
  );
}

export function calcQuotationTotalExtended(input: {
  negotiated_price?: number;
  property_price?: number;
  brokerage?: number;
  registration_charges?: number;
  stamp_duty?: number;
  maintenance?: number;
  parking_charges?: number;
  legal_charges?: number;
  additional_charges?: number;
  taxes?: number;
  discount?: number;
}) {
  const base = Number(input.negotiated_price || input.property_price || 0);
  return (
    base +
    Number(input.brokerage || 0) +
    Number(input.registration_charges || 0) +
    Number(input.stamp_duty || 0) +
    Number(input.maintenance || 0) +
    Number(input.parking_charges || 0) +
    Number(input.legal_charges || 0) +
    Number(input.additional_charges || 0) +
    Number(input.taxes || 0) -
    Number(input.discount || 0)
  );
}

export type QuotationExportInput = {
  quotation_number: string;
  template_id: string;
  status: string;
  recipient_name?: string | null;
  recipient_whatsapp?: string | null;
  property_code?: string | null;
  property_title?: string | null;
  property_locality?: string | null;
  property_city?: string | null;
  property_type?: string | null;
  bhk?: number | null;
  area?: number | null;
  area_unit?: string | null;
  dealer_name?: string | null;
  dealer_phone?: string | null;
  property_price: number;
  negotiated_price: number;
  token_amount?: number;
  booking_amount?: number;
  brokerage: number;
  registration_charges: number;
  stamp_duty?: number;
  maintenance: number;
  parking_charges?: number;
  legal_charges?: number;
  additional_charges: number;
  taxes: number;
  discount: number;
  total: number;
  payment_terms?: string | null;
  validity_date?: string | null;
  possession_timeline?: string | null;
  special_instructions?: string | null;
  terms?: string | null;
  include_visit_invite?: boolean;
};

export function quotationLineItems(q: QuotationExportInput) {
  const template = getQuotationTemplate(q.template_id);
  // Consideration lines only — token/booking are advances shown separately (not added into total).
  const moneyFields: QuotationFieldKey[] = [
    "property_price",
    "negotiated_price",
    "brokerage",
    "registration_charges",
    "stamp_duty",
    "maintenance",
    "parking_charges",
    "legal_charges",
    "additional_charges",
    "taxes",
    "discount",
  ];
  const values: Record<string, number> = {
    property_price: Number(q.property_price || 0),
    negotiated_price: Number(q.negotiated_price || 0),
    brokerage: Number(q.brokerage || 0),
    registration_charges: Number(q.registration_charges || 0),
    stamp_duty: Number(q.stamp_duty || 0),
    maintenance: Number(q.maintenance || 0),
    parking_charges: Number(q.parking_charges || 0),
    legal_charges: Number(q.legal_charges || 0),
    additional_charges: Number(q.additional_charges || 0),
    taxes: Number(q.taxes || 0),
    discount: Number(q.discount || 0),
  };

  // Prefer negotiated as the consideration base when both prices exist.
  const fields = moneyFields.filter((key) => {
    if (!template.fields.includes(key)) return false;
    if (key === "property_price" && Number(q.negotiated_price || 0) > 0 && template.fields.includes("negotiated_price")) {
      return false;
    }
    return true;
  });

  return fields.map((key) => ({
    key,
    label: QUOTATION_FIELD_LABELS[key],
    amount: values[key] || 0,
  }));
}

export function quotationAdvanceItems(q: QuotationExportInput) {
  const template = getQuotationTemplate(q.template_id);
  const items: { key: QuotationFieldKey; label: string; amount: number }[] = [];
  if (template.fields.includes("token_amount") && Number(q.token_amount || 0) > 0) {
    items.push({
      key: "token_amount",
      label: QUOTATION_FIELD_LABELS.token_amount,
      amount: Number(q.token_amount || 0),
    });
  }
  if (template.fields.includes("booking_amount") && Number(q.booking_amount || 0) > 0) {
    items.push({
      key: "booking_amount",
      label: QUOTATION_FIELD_LABELS.booking_amount,
      amount: Number(q.booking_amount || 0),
    });
  }
  return items;
}

export function buildWhatsAppQuotationMessage(q: QuotationExportInput) {
  const template = getQuotationTemplate(q.template_id);
  const propertyBits = [
    q.property_title,
    q.property_code ? `(${q.property_code})` : null,
    [q.property_locality, q.property_city].filter(Boolean).join(", ") || null,
    q.bhk != null ? `${q.bhk} BHK` : null,
    q.area != null ? `${q.area} ${q.area_unit || "sqft"}` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const lines = [
    `*Property Quotation — ${q.quotation_number}*`,
    template.name,
    "",
    q.recipient_name ? `Dear ${q.recipient_name},` : "Hello,",
    "Please find the quotation for the property below:",
    "",
    propertyBits ? `🏠 *Property:* ${propertyBits}` : null,
    `💰 *Offered price:* ${formatInr(q.negotiated_price || q.property_price)}`,
    `🧾 *Quotation total:* ${formatInr(q.total)}`,
    q.token_amount ? `Token: ${formatInr(q.token_amount)}` : null,
    q.booking_amount ? `Booking: ${formatInr(q.booking_amount)}` : null,
    q.validity_date ? `Valid till: ${formatDate(q.validity_date)}` : null,
    q.payment_terms ? `Payment terms: ${q.payment_terms}` : null,
    q.possession_timeline ? `Possession: ${q.possession_timeline}` : null,
    q.special_instructions ? `\nNotes: ${q.special_instructions}` : null,
    q.include_visit_invite || template.id === "visit_ready"
      ? "\n📅 Happy to schedule a site visit at your convenience — reply with a preferred slot."
      : null,
    "",
    q.dealer_name ? `— ${q.dealer_name}` : "— Sambhaal dealer",
    q.dealer_phone ? `Call / WhatsApp: ${q.dealer_phone}` : null,
  ].filter((line) => line != null) as string[];

  return lines.join("\n");
}

export function quotationExportRows(q: QuotationExportInput) {
  const items = quotationLineItems(q);
  return [
    ["Quotation number", q.quotation_number],
    ["Template", getQuotationTemplate(q.template_id).name],
    ["Status", q.status],
    ["Recipient name", q.recipient_name || ""],
    ["Recipient WhatsApp", q.recipient_whatsapp || ""],
    ["Dealer", q.dealer_name || ""],
    ["Dealer phone", q.dealer_phone || ""],
    ["Property code", q.property_code || ""],
    ["Property title", q.property_title || ""],
    ["Locality", q.property_locality || ""],
    ["City", q.property_city || ""],
    ["Type", q.property_type || ""],
    ["BHK", q.bhk != null ? String(q.bhk) : ""],
    ["Area", q.area != null ? `${q.area} ${q.area_unit || "sqft"}` : ""],
    ...items.map((item) => [item.label, item.amount]),
    ["Total", q.total],
    ["Payment terms", q.payment_terms || ""],
    ["Validity date", q.validity_date ? formatDate(q.validity_date) : ""],
    ["Possession timeline", q.possession_timeline || ""],
    ["Special instructions", q.special_instructions || ""],
    ["Terms & conditions", q.terms || ""],
  ];
}
