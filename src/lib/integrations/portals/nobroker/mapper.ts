import type { PortalLeadInput, PortalPropertyPayload } from "../types";

export function mapNobrokerProperty(property: PortalPropertyPayload) {
  return {
    portal: "nobroker",
    property_code: property.propertyCode,
    title: property.title,
    type: property.propertyType,
    intent: property.listingType,
    city: property.city,
    locality: property.locality,
    street: property.address ?? "",
    rent_or_price: property.price,
    negotiable: property.negotiable,
    bedrooms: property.bhk ?? null,
    bathrooms: property.bathrooms ?? null,
    built_up_area: property.area ?? null,
    furnishing: property.furnishing ?? null,
    description: property.description ?? "",
    photos: property.images ?? [],
    amenities: property.amenities ?? [],
    owner_name: property.dealerContact?.ownerName ?? property.dealerContact?.businessName ?? null,
    owner_phone: property.dealerContact?.phone ?? property.dealerContact?.whatsapp ?? null,
    // NoBroker may omit dealer email depending on listing type.
  };
}

export function normalizeNobrokerLead(payload: Record<string, unknown>): PortalLeadInput | null {
  const externalLeadId = String(payload.nbLeadId || payload.leadId || payload.id || "").trim();
  const name = String(payload.customerName || payload.name || "").trim();
  const mobile = String(payload.customerPhone || payload.mobile || "").replace(/\D/g, "");
  if (!externalLeadId || !name || mobile.length < 10) return null;
  return {
    externalLeadId,
    name,
    mobile,
    email: payload.customerEmail ? String(payload.customerEmail) : null,
    message: payload.note ? String(payload.note) : null,
    intent: payload.intent ? String(payload.intent) : "rent",
    preferredLocation: payload.locality ? String(payload.locality) : null,
    budgetMax: payload.budget != null ? Number(payload.budget) : null,
    externalListingId: payload.propertyId ? String(payload.propertyId) : null,
    raw: payload,
  };
}
