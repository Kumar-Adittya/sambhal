import { ensureSeeded, sql } from "@/lib/db";

export type PropertyMatch = {
  listing_id: string;
  title: string;
  locality: string | null;
  city: string | null;
  bhk: number | null;
  property_type: string | null;
  listing_type: string | null;
  price: number | null;
  slug: string | null;
  microsite_url: string;
  match_score: number;
  match_reasons: string[];
};

/**
 * Match inventory to lead preferences using budget, location, type, BHK, sale/rent.
 * Scores from actual field overlap — not fabricated AI rankings.
 */
export async function recommendPropertiesForLead(input: {
  accountId: string;
  leadId: string;
  accountSlug: string;
  limit?: number;
}) {
  await ensureSeeded();
  const lead = await sql<{
    id: string;
    budget_min: number | null;
    budget_max: number | null;
    preferred_location: string | null;
    intent: string | null;
    interested_type: string | null;
    bedrooms: number | null;
    property_type: string | null;
    listing_type: string | null;
  }>(
    `select id, budget_min, budget_max, preferred_location, intent, interested_type,
            null::int as bedrooms,
            interested_type as property_type,
            intent as listing_type
     from leads where account_id=$1 and id=$2`,
    [input.accountId, input.leadId],
  ).then((rows) => rows[0]);

  if (!lead) return { lead: null, matches: [] as PropertyMatch[] };

  const listings = await sql<{
    id: string;
    title: string;
    locality: string | null;
    city: string | null;
    bhk: number | null;
    property_type: string | null;
    listing_type: string | null;
    price: number | null;
    availability: string;
  }>(
    `select id, title, locality, city, bhk, property_type, listing_type, price, availability
     from listings
     where account_id=$1 and active = true
       and availability not in ('sold','rented','unpublished')
     order by updated_at desc
     limit 200`,
    [input.accountId],
  );

  const wantListing = (lead.listing_type || lead.intent || "").toLowerCase();
  const wantsRent =
    wantListing.includes("rent") || wantListing.includes("lease") || wantListing === "rental";
  const wantsSale =
    wantListing.includes("buy") ||
    wantListing.includes("sale") ||
    wantListing.includes("sell") ||
    wantListing === "purchase";

  function intentCompatible(listingType: string | null) {
    if (!wantListing || !listingType) return true;
    const lt = listingType.toLowerCase();
    const isRent = lt === "rent" || lt === "lease";
    const isSale = lt === "buy" || lt === "sell" || lt === "sale";
    if (wantsRent && !wantsSale) return isRent;
    if (wantsSale && !wantsRent) return isSale;
    if (wantsRent && wantsSale) return isRent || isSale;
    return (
      lt.includes(wantListing) ||
      wantListing.includes(lt) ||
      (wantListing.includes("rent") && isRent) ||
      ((wantListing.includes("sale") || wantListing.includes("buy")) && isSale)
    );
  }

  const matches: PropertyMatch[] = [];
  for (const listing of listings) {
    if (!intentCompatible(listing.listing_type)) continue;

    // Hard exclude clearly out-of-budget listings (more than 10% over max).
    if (lead.budget_max != null && listing.price != null && listing.price > lead.budget_max * 1.1) {
      continue;
    }
    // Hard exclude listings below min budget by more than 20% when a floor is set.
    if (lead.budget_min != null && listing.price != null && listing.price < lead.budget_min * 0.8) {
      continue;
    }

    let score = 0;
    const reasons: string[] = [];

    if (lead.budget_max != null && listing.price != null) {
      if (listing.price <= lead.budget_max) {
        score += 25;
        reasons.push("Within max budget");
      } else {
        score += 8;
        reasons.push("Slightly above max budget (within 10%)");
      }
    }
    if (lead.budget_min != null && listing.price != null && listing.price >= lead.budget_min) {
      score += 10;
      reasons.push("Meets min budget");
    }

    const loc = (lead.preferred_location || "").toLowerCase();
    if (loc) {
      const hay = `${listing.locality || ""} ${listing.city || ""} ${listing.title}`.toLowerCase();
      if (hay.includes(loc) || loc.split(/[\s,]+/).some((p) => p.length > 2 && hay.includes(p))) {
        score += 30;
        reasons.push("Location match");
      }
    }

    if (lead.bedrooms != null && listing.bhk != null && lead.bedrooms === listing.bhk) {
      score += 20;
      reasons.push(`${listing.bhk} BHK match`);
    }

    const wantType = (lead.property_type || "").toLowerCase();
    if (wantType && listing.property_type?.toLowerCase().includes(wantType)) {
      score += 15;
      reasons.push("Property type match");
    }

    if (wantListing && listing.listing_type) {
      score += 15;
      reasons.push("Sale/rent preference match");
    }

    if (score <= 0) continue;

    matches.push({
      listing_id: listing.id,
      title: listing.title,
      locality: listing.locality,
      city: listing.city,
      bhk: listing.bhk,
      property_type: listing.property_type,
      listing_type: listing.listing_type,
      price: listing.price,
      slug: listing.id,
      microsite_url: `/site/${input.accountSlug}/property/${listing.id}`,
      match_score: score,
      match_reasons: reasons,
    });
  }

  matches.sort((a, b) => b.match_score - a.match_score);
  return {
    lead,
    matches: matches.slice(0, input.limit ?? 5),
  };
}

export function propertyShareMessage(input: {
  customerName: string;
  dealerName: string;
  property: PropertyMatch;
  baseUrl?: string;
}) {
  const url = input.baseUrl
    ? `${input.baseUrl.replace(/\/$/, "")}${input.property.microsite_url}`
    : input.property.microsite_url;
  const price =
    input.property.price != null
      ? `₹${Number(input.property.price).toLocaleString("en-IN")}`
      : "Price on request";
  return `Hi ${input.customerName},

Based on your preferences, you may like:

${input.property.title}
${input.property.locality || ""}${input.property.city ? `, ${input.property.city}` : ""}
${input.property.bhk ? `${input.property.bhk} BHK · ` : ""}${price}

View details: ${url}

Regards,
${input.dealerName}`;
}
