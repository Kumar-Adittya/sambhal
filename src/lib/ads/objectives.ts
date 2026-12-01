/**
 * Outcome-Driven Ad Experience (ODAX) objectives for Marketing API v21+.
 * Legacy objectives are not offered for new campaign creation.
 * Source: Meta Marketing API changelog / campaign reference.
 */

export const META_GRAPH_DEFAULT = "v21.0";

export const ODAX_OBJECTIVES = [
  "OUTCOME_LEADS",
  "OUTCOME_TRAFFIC",
  "OUTCOME_AWARENESS",
  "OUTCOME_ENGAGEMENT",
  "OUTCOME_SALES",
] as const;

export type OdaxObjective = (typeof ODAX_OBJECTIVES)[number];

/** Map legacy Phase 8 values to ODAX for continued draft creation. */
export function normalizeObjective(raw: string | null | undefined): OdaxObjective {
  const v = String(raw || "").trim().toUpperCase();
  if ((ODAX_OBJECTIVES as readonly string[]).includes(v)) return v as OdaxObjective;
  if (v === "LEAD_GENERATION" || v === "LEADS") return "OUTCOME_LEADS";
  if (v === "LINK_CLICKS" || v === "TRAFFIC") return "OUTCOME_TRAFFIC";
  if (v === "BRAND_AWARENESS" || v === "REACH" || v === "AWARENESS") return "OUTCOME_AWARENESS";
  if (v === "POST_ENGAGEMENT" || v === "ENGAGEMENT") return "OUTCOME_ENGAGEMENT";
  if (v === "CONVERSIONS" || v === "SALES" || v === "CATALOG_SALES") return "OUTCOME_SALES";
  return "OUTCOME_LEADS";
}

export function objectiveLabel(objective: string) {
  switch (normalizeObjective(objective)) {
    case "OUTCOME_LEADS":
      return "Leads";
    case "OUTCOME_TRAFFIC":
      return "Traffic";
    case "OUTCOME_AWARENESS":
      return "Awareness";
    case "OUTCOME_ENGAGEMENT":
      return "Engagement";
    case "OUTCOME_SALES":
      return "Sales";
    default:
      return objective;
  }
}

/** Optimization goals allowed per objective for dealer real-estate flows. */
export function optimizationGoalsFor(objective: OdaxObjective): string[] {
  switch (objective) {
    case "OUTCOME_LEADS":
      return ["LEAD_GENERATION", "QUALITY_LEAD"];
    case "OUTCOME_TRAFFIC":
      return ["LINK_CLICKS", "LANDING_PAGE_VIEWS"];
    case "OUTCOME_AWARENESS":
      return ["REACH", "IMPRESSIONS"];
    case "OUTCOME_ENGAGEMENT":
      return ["POST_ENGAGEMENT", "PAGE_LIKES"];
    case "OUTCOME_SALES":
      return ["OFFSITE_CONVERSIONS", "LINK_CLICKS"];
    default:
      return [];
  }
}

export function defaultBillingEvent(optimizationGoal: string) {
  if (optimizationGoal === "LINK_CLICKS") return "LINK_CLICKS";
  return "IMPRESSIONS";
}

export const SPECIAL_AD_CATEGORIES = [
  "HOUSING",
  "EMPLOYMENT",
  "FINANCIAL_PRODUCTS_SERVICES",
  "ISSUES_ELECTIONS_POLITICS",
  "NONE",
] as const;

export type SpecialAdCategory = (typeof SPECIAL_AD_CATEGORIES)[number];

/** Real-estate templates default to HOUSING. */
export function defaultSpecialAdCategories(forRealEstate = true): SpecialAdCategory[] {
  return forRealEstate ? ["HOUSING"] : ["NONE"];
}
