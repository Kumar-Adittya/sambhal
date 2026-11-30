import type { PortalLeadInput, PortalPropertyPayload } from "../types";

export function mapMagicbricksProperty(property: PortalPropertyPayload) {
  return {
    portal: "magicbricks",
    id: property.propertyCode,
    title: property.title,
    propertyType: property.propertyType,
    lookingFor: property.listingType,
    city: property.city,
    locality: property.locality,
    address: property.address ?? "",
    expectedPrice: property.price,
    priceNegotiable: property.negotiable,
    bedrooms: property.bhk ?? null,
    bathrooms: property.bathrooms ?? null,
    coveredArea: property.area ?? null,
    coveredAreaUnit: property.areaUnit ?? "sqft",
    furnishStatus: property.furnishing ?? null,
    description: property.description ?? "",
    images: property.images ?? [],
    amenities: property.amenities ?? [],
    availability: property.availability,
    contactName: property.dealerContact?.ownerName ?? property.dealerContact?.businessName ?? null,
    contactMobile: property.dealerContact?.phone ?? property.dealerContact?.whatsapp ?? null,
    contactEmail: property.dealerContact?.email ?? null,
  };
}

export function normalizeMagicbricksLead(
  payload: Record<string, unknown>,
): PortalLeadInput | null {
  const externalLeadId = String(payload.mbLeadId || payload.leadId || payload.id || "").trim();
  const name = String(payload.userName || payload.name || "").trim();
  const mobile = String(payload.userMobile || payload.mobile || "").replace(/\D/g, "");
  if (!externalLeadId || !name || mobile.length < 10) return null;
  return {
    externalLeadId,
    name,
    mobile,
    email: payload.userEmail ? String(payload.userEmail) : null,
    message: payload.queryMsg ? String(payload.queryMsg) : null,
    intent: "buy",
    preferredLocation: payload.locality ? String(payload.locality) : null,
    budgetMax: payload.budget != null ? Number(payload.budget) : null,
    externalListingId: payload.propertyId ? String(payload.propertyId) : null,
    raw: payload,
  };
}
