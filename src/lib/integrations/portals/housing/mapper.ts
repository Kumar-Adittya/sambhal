import type { PortalLeadInput, PortalPropertyPayload } from "../types";

export function mapHousingProperty(property: PortalPropertyPayload) {
  return {
    portal: "housing",
    listing_id: property.propertyCode,
    name: property.title,
    property_type: property.propertyType,
    transaction_type: property.listingType,
    city: property.city,
    locality: property.locality,
    address: property.address ?? "",
    price: property.price,
    is_negotiable: property.negotiable,
    bedroom_count: property.bhk ?? null,
    bathroom_count: property.bathrooms ?? null,
    area_sqft: property.area ?? null,
    furnishing_status: property.furnishing ?? null,
    description: property.description ?? "",
    photo_urls: property.images ?? [],
    amenities: property.amenities ?? [],
    status: property.availability,
    seller_name: property.dealerContact?.businessName ?? null,
    seller_phone: property.dealerContact?.phone ?? property.dealerContact?.whatsapp ?? null,
    seller_email: property.dealerContact?.email ?? null,
  };
}

export function normalizeHousingLead(payload: Record<string, unknown>): PortalLeadInput | null {
  const externalLeadId = String(payload.lead_id || payload.id || "").trim();
  const name = String(payload.lead_name || payload.name || "").trim();
  const mobile = String(payload.phone_number || payload.mobile || "").replace(/\D/g, "");
  if (!externalLeadId || !name || mobile.length < 10) return null;
  return {
    externalLeadId,
    name,
    mobile,
    email: payload.email ? String(payload.email) : null,
    message: payload.requirement ? String(payload.requirement) : null,
    intent: "buy",
    preferredLocation: payload.locality ? String(payload.locality) : null,
    budgetMax: payload.max_budget != null ? Number(payload.max_budget) : null,
    externalListingId: payload.listing_id ? String(payload.listing_id) : null,
    raw: payload,
  };
}
