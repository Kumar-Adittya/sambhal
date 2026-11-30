import type { PortalLeadInput, PortalPropertyPayload } from "../types";

export function mapNinetyNineAcresProperty(property: PortalPropertyPayload) {
  return {
    portal: "99acres",
    PropertyCode: property.propertyCode,
    PropTitle: property.title,
    PropType: property.propertyType,
    ListingCategory: property.listingType,
    City: property.city,
    Locality: property.locality,
    Address: property.address ?? "",
    Price: property.price,
    Negotiable: property.negotiable ? "Y" : "N",
    Bedroom: property.bhk ?? "",
    Bathroom: property.bathrooms ?? "",
    BuiltUpArea: property.area ?? "",
    AreaUnit: property.areaUnit ?? "sqft",
    Furnish: property.furnishing ?? "",
    Description: property.description ?? "",
    ImageURLs: property.images ?? [],
    Amenities: property.amenities ?? [],
    Availability: property.availability,
    DealerName: property.dealerContact?.businessName ?? null,
    DealerContact: property.dealerContact?.phone ?? property.dealerContact?.whatsapp ?? null,
    DealerEmail: property.dealerContact?.email ?? null,
  };
}

export function normalizeNinetyNineAcresLead(
  payload: Record<string, unknown>,
): PortalLeadInput | null {
  const externalLeadId = String(
    payload.enquiryId || payload.leadId || payload.id || "",
  ).trim();
  const name = String(payload.name || payload.buyerName || "").trim();
  const mobile = String(payload.mobile || payload.phone || "").replace(/\D/g, "");
  if (!externalLeadId || !name || mobile.length < 10) return null;
  return {
    externalLeadId,
    name,
    mobile,
    email: payload.email ? String(payload.email) : null,
    message: payload.message ? String(payload.message) : null,
    intent: payload.intent ? String(payload.intent) : "buy",
    preferredLocation: payload.locality ? String(payload.locality) : null,
    budgetMax: payload.budget != null ? Number(payload.budget) : null,
    externalListingId: payload.propertyId ? String(payload.propertyId) : null,
    raw: payload,
  };
}
