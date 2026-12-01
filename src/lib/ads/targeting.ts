/**
 * Server-side Special Ad Category (housing) targeting validation.
 * Rules sourced from Meta Special Ad Categories docs — not invented.
 * Does not silently rewrite dealer targeting; returns actionable errors.
 */

export type TargetingSpec = {
  age_min?: number;
  age_max?: number;
  genders?: number[];
  geo_locations?: {
    countries?: string[];
    regions?: { key: string }[];
    cities?: { key: string; radius?: number; distance_unit?: string }[];
    zips?: { key: string }[];
    custom_locations?: unknown[];
    location_types?: string[];
  };
  excluded_geo_locations?: Record<string, unknown>;
  flexible_spec?: unknown[];
  exclusions?: Record<string, unknown>;
  custom_audiences?: { id: string }[];
  excluded_custom_audiences?: { id: string }[];
  lookalike_audiences?: unknown[];
  interests?: { id: string; name?: string }[];
  behaviors?: unknown[];
  publisher_platforms?: string[];
  facebook_positions?: string[];
  instagram_positions?: string[];
  device_platforms?: string[];
  [key: string]: unknown;
};

export type TargetingValidation = {
  ok: boolean;
  errors: { code: string; message: string; guidance: string }[];
};

const UNSUPPORTED_LOCATION_KEYS = [
  "zips",
  "neighborhoods",
  "subcities",
  "metro_areas",
  "small_geo_areas",
  "subneighborhoods",
  "electoral_districts",
] as const;

export function validateHousingTargeting(targeting: TargetingSpec): TargetingValidation {
  const errors: TargetingValidation["errors"] = [];

  // Gender: specific gender cannot be chosen for HOUSING
  if (Array.isArray(targeting.genders) && targeting.genders.length > 0) {
    const allGenders =
      targeting.genders.includes(1) &&
      targeting.genders.includes(2) &&
      targeting.genders.length === 2;
    if (!allGenders) {
      errors.push({
        code: "housing_gender_restricted",
        message: "Housing ads cannot target a specific gender.",
        guidance:
          "Remove the genders field (recommended) or include all genders. Meta Special Ad Category HOUSING restriction.",
      });
    }
  }

  // Age: generally fixed 18–65+ for housing
  const ageMin = targeting.age_min ?? 18;
  const ageMax = targeting.age_max ?? 65;
  if (ageMin > 18 || ageMax < 65) {
    errors.push({
      code: "housing_age_restricted",
      message: `Housing ads require age range 18–65+ (got ${ageMin}–${ageMax}).`,
      guidance:
        "Set age_min=18 and age_max=65 (or omit ages to use Meta defaults). Narrower age bands are not permitted for HOUSING.",
    });
  }

  if (targeting.excluded_geo_locations && Object.keys(targeting.excluded_geo_locations).length) {
    errors.push({
      code: "housing_location_exclusion",
      message: "Location exclusions are not supported for housing ads.",
      guidance: "Remove excluded_geo_locations from the targeting spec before publishing.",
    });
  }

  const geo = targeting.geo_locations || {};
  for (const key of UNSUPPORTED_LOCATION_KEYS) {
    const val = (geo as Record<string, unknown>)[key];
    if (Array.isArray(val) && val.length) {
      errors.push({
        code: "housing_location_granularity",
        message: `Location type "${key}" is not supported for housing ads.`,
        guidance:
          "Use countries, regions, or cities with required minimum radius (≥15 mi / 25 km US/CA, ≥15 km Europe). Avoid ZIP, neighborhood, and sub-city targeting.",
      });
    }
  }

  if (Array.isArray(targeting.lookalike_audiences) && targeting.lookalike_audiences.length) {
    errors.push({
      code: "housing_lookalike_restricted",
      message: "Lookalike audiences are unavailable for housing ads.",
      guidance: "Remove lookalike_audiences. Use geo targeting and permitted interests only.",
    });
  }

  if (targeting.exclusions && Object.keys(targeting.exclusions).length) {
    errors.push({
      code: "housing_detailed_exclusion",
      message: "Detailed targeting exclusions are not permitted for housing ads.",
      guidance: "Remove exclusions / interest exclusions from the targeting spec.",
    });
  }

  if (Array.isArray(targeting.behaviors) && targeting.behaviors.length) {
    errors.push({
      code: "housing_behavior_restricted",
      message: "Behavior targeting is not permitted for housing ads.",
      guidance: "Remove behaviors from targeting. Only approved interest lists may apply.",
    });
  }

  // Must have some geo
  const hasCountry = Array.isArray(geo.countries) && geo.countries.length > 0;
  const hasCity = Array.isArray(geo.cities) && geo.cities.length > 0;
  const hasRegion = Array.isArray(geo.regions) && geo.regions.length > 0;
  if (!hasCountry && !hasCity && !hasRegion) {
    errors.push({
      code: "geo_required",
      message: "At least one geo location (country, region, or city) is required.",
      guidance: "Add geo_locations.countries (e.g. [\"IN\"]) or compliant city targeting.",
    });
  }

  return { ok: errors.length === 0, errors };
}

export function defaultIndiaHousingTargeting(): TargetingSpec {
  return {
    age_min: 18,
    age_max: 65,
    geo_locations: {
      countries: ["IN"],
    },
    publisher_platforms: ["facebook", "instagram"],
    facebook_positions: ["feed", "story"],
    instagram_positions: ["stream", "story", "reels"],
    device_platforms: ["mobile", "desktop"],
  };
}
