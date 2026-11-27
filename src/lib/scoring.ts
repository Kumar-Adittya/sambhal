import type { Lead, Listing, ScoreLabel } from "./types";

export interface ScoringRule {
  rule_key: string;
  label: string;
  points: number;
  enabled: boolean;
}

export const DEFAULT_SCORING_RULES: ScoringRule[] = [
  { rule_key: "budget_match", label: "Budget matches property price", points: 25, enabled: true },
  { rule_key: "location_match", label: "Preferred location matches", points: 15, enabled: true },
  { rule_key: "buy_intent", label: "Buying intent stated", points: 20, enabled: true },
  { rule_key: "site_visit", label: "Requested site visit", points: 20, enabled: true },
  { rule_key: "callback", label: "Requested callback", points: 10, enabled: true },
  { rule_key: "quotation", label: "Requested quotation", points: 15, enabled: true },
  { rule_key: "whatsapp_engaged", label: "Active WhatsApp engagement", points: 10, enabled: true },
  { rule_key: "repeat_enquiry", label: "Multiple enquiries", points: 10, enabled: true },
];

export function scoreLabelFromPoints(score: number): ScoreLabel {
  if (score >= 60) return "hot";
  if (score >= 30) return "warm";
  return "cold";
}

export function computeLeadScore(input: {
  lead: Partial<Lead>;
  listing?: Partial<Listing> | null;
  rules?: ScoringRule[];
  flags?: {
    siteVisit?: boolean;
    callback?: boolean;
    quotation?: boolean;
    whatsappEngaged?: boolean;
    repeatEnquiry?: boolean;
  };
}) {
  const rules = (input.rules ?? DEFAULT_SCORING_RULES).filter((r) => r.enabled);
  const pointsByKey = Object.fromEntries(rules.map((r) => [r.rule_key, r.points]));
  const reasons: string[] = [];
  let score = 0;

  const add = (key: string, ok: boolean, reason: string) => {
    if (!ok || pointsByKey[key] == null) return;
    score += pointsByKey[key];
    reasons.push(`${reason} (+${pointsByKey[key]})`);
  };

  const budget = input.lead.budget_max ?? input.lead.budget_min;
  const price = input.listing?.price;
  if (budget != null && price != null) {
    const ratio = Number(budget) / Number(price);
    add("budget_match", ratio >= 0.85 && ratio <= 1.25, "Budget aligns with listing price");
  }

  if (input.lead.preferred_location && input.listing?.locality) {
    const pref = input.lead.preferred_location.toLowerCase();
    const loc = `${input.listing.locality} ${input.listing.city}`.toLowerCase();
    add("location_match", loc.includes(pref) || pref.includes(input.listing.locality.toLowerCase()), "Preferred locality matches listing");
  }

  add("buy_intent", input.lead.intent === "buy", "Customer expressed buying intent");
  add("site_visit", Boolean(input.flags?.siteVisit), "Site visit requested");
  add("callback", Boolean(input.flags?.callback), "Callback requested");
  add("quotation", Boolean(input.flags?.quotation), "Quotation requested");
  add("whatsapp_engaged", Boolean(input.flags?.whatsappEngaged), "Engaged on WhatsApp");
  add("repeat_enquiry", Boolean(input.flags?.repeatEnquiry), "Repeat enquiry detected");

  return {
    score,
    score_label: scoreLabelFromPoints(score),
    score_explanation: reasons.length ? reasons.join("; ") : "Insufficient signals yet",
  };
}
