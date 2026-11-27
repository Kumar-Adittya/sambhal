export type QrTemplateId = "classic" | "board" | "card";

export type QrTemplateTheme = {
  id: QrTemplateId;
  name: string;
  blurb: string;
  mood: string;
  bestFor: string;
  accent: string;
  soft: string;
  ink: string;
  paper: string;
};

export const QR_TEMPLATES: QrTemplateTheme[] = [
  {
    id: "classic",
    name: "Classic flyer",
    blurb: "Clean white flyer with property photo, price, and a large QR.",
    mood: "Print-ready handout for site desks and WhatsApp shares",
    bestFor: "Property boards & lead magnets",
    accent: "#0F3D2E",
    soft: "#E7F1EC",
    ink: "#17211C",
    paper: "#FFFFFF",
  },
  {
    id: "board",
    name: "Outdoor board",
    blurb: "Bold photo-led board with QR corner callout for gate and roadside use.",
    mood: "High-contrast outdoor signage with price strip",
    bestFor: "Hoardings & project gates",
    accent: "#6B4F2A",
    soft: "#F4EBDD",
    ink: "#1C140C",
    paper: "#1A1510",
  },
  {
    id: "card",
    name: "Visiting card",
    blurb: "Compact dealer card with microsite branding and scan-to-open property link.",
    mood: "Pocket-sized networking card",
    bestFor: "Visiting cards & envelopes",
    accent: "#1F4E79",
    soft: "#E8F1F8",
    ink: "#102033",
    paper: "#FFFFFF",
  },
];

export function getQrTemplate(id: string | null | undefined): QrTemplateTheme {
  return QR_TEMPLATES.find((t) => t.id === id) || QR_TEMPLATES[0];
}

export function isQrTemplateId(value: unknown): value is QrTemplateId {
  return value === "classic" || value === "board" || value === "card";
}
