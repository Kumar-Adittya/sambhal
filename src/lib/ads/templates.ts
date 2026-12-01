import type { OdaxObjective } from "@/lib/ads/objectives";
import { defaultIndiaHousingTargeting } from "@/lib/ads/targeting";

export type CampaignTemplate = {
  key: string;
  name: string;
  description: string;
  objective: OdaxObjective;
  suggestedPrimaryText: string;
  suggestedHeadline: string;
  suggestedDescription: string;
  callToAction: string;
  optimizationGoal: string;
  note: string;
};

/**
 * Suggested real-estate configurations only — never auto-publish.
 * Copy is illustrative; dealers must review targeting, creatives, and budget.
 * No guaranteed leads or sales claims.
 */
export const PROPERTY_CAMPAIGN_TEMPLATES: CampaignTemplate[] = [
  {
    key: "new_project_launch",
    name: "New Project Launch",
    description: "Announce a residential project launch and collect enquiry form fills.",
    objective: "OUTCOME_LEADS",
    suggestedPrimaryText:
      "New residential project now open for enquiries. Register interest to get brochure details and inventory updates.",
    suggestedHeadline: "New project — enquire today",
    suggestedDescription: "Dealer-provided inventory only. Prices shown must match your listing.",
    callToAction: "SIGN_UP",
    optimizationGoal: "LEAD_GENERATION",
    note: "Template suggestion only. Review Special Ad Category HOUSING targeting before publish.",
  },
  {
    key: "residential_enquiry",
    name: "Residential Property Enquiry",
    description: "Drive Instant Form or landing-page enquiries for homes.",
    objective: "OUTCOME_LEADS",
    suggestedPrimaryText:
      "Looking for a home? Share your requirements and our team will share matching options from our inventory.",
    suggestedHeadline: "Homes for enquiry",
    suggestedDescription: "Connect with our sales desk for available units.",
    callToAction: "GET_QUOTE",
    optimizationGoal: "LEAD_GENERATION",
    note: "Does not guarantee leads or conversions.",
  },
  {
    key: "commercial_promotion",
    name: "Commercial Property Promotion",
    description: "Promote commercial inventory to enquiry volume.",
    objective: "OUTCOME_LEADS",
    suggestedPrimaryText:
      "Commercial spaces available. Request details for floor plates, location, and current availability.",
    suggestedHeadline: "Commercial space enquiry",
    suggestedDescription: "Availability subject to inventory.",
    callToAction: "LEARN_MORE",
    optimizationGoal: "LEAD_GENERATION",
    note: "Confirm commercial creative assets belong to your dealership.",
  },
  {
    key: "plot_promotion",
    name: "Residential Plot Promotion",
    description: "Collect interest for residential plots.",
    objective: "OUTCOME_LEADS",
    suggestedPrimaryText:
      "Residential plots available in select locations. Register to receive layout and pricing details from our team.",
    suggestedHeadline: "Plot enquiry",
    suggestedDescription: "Subject to availability.",
    callToAction: "SIGN_UP",
    optimizationGoal: "LEAD_GENERATION",
    note: "Housing Special Ad Category applies.",
  },
  {
    key: "ready_to_move",
    name: "Ready-to-Move Property",
    description: "Promote ready-to-move homes with Instant Forms.",
    objective: "OUTCOME_LEADS",
    suggestedPrimaryText:
      "Ready-to-move homes available. Book a callback to discuss units that match your budget and locality.",
    suggestedHeadline: "Ready to move",
    suggestedDescription: "Schedule a conversation with our advisors.",
    callToAction: "CALL_NOW",
    optimizationGoal: "LEAD_GENERATION",
    note: "Template only — verify unit availability before advertising.",
  },
  {
    key: "site_visit",
    name: "Site Visit Registration",
    description: "Collect site-visit registrations via lead forms.",
    objective: "OUTCOME_LEADS",
    suggestedPrimaryText:
      "Visit the project site this week. Register your preferred slot and our team will confirm availability.",
    suggestedHeadline: "Register for site visit",
    suggestedDescription: "Slots subject to staff availability.",
    callToAction: "SIGN_UP",
    optimizationGoal: "LEAD_GENERATION",
    note: "No guaranteed visits or sales.",
  },
];

export function getCampaignTemplate(key: string) {
  return PROPERTY_CAMPAIGN_TEMPLATES.find((t) => t.key === key) || null;
}

export function templateDefaults(key: string) {
  const t = getCampaignTemplate(key);
  if (!t) return null;
  return {
    template: t,
    targeting: defaultIndiaHousingTargeting(),
    special_ad_categories: ["HOUSING"] as const,
    special_ad_category_country: ["IN"] as const,
  };
}
