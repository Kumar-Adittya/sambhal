import type { PortalLeadInput, PortalPropertyPayload } from "../types";

export function mapJustdialProperty(property: PortalPropertyPayload) {
  return {
    portal: "justdial",
    ref_id: property.propertyCode,
    business_category: "Real Estate Agents",
    listing_title: property.title,
    city: property.city,
    area: property.locality,
    full_address: property.address ?? `${property.locality}, ${property.city}`,
    price_inr: property.price,
    bhk: property.bhk ?? null,
    property_type: property.propertyType,
    description: property.description ?? "",
    images: property.images ?? [],
    // Justdial often uses manual / CSV workflows rather than open publish APIs.
    distribution_channel: "authorized_csv_or_manual",
    contact_person: property.dealerContact?.ownerName ?? property.dealerContact?.businessName ?? null,
    contact_mobile: property.dealerContact?.phone ?? property.dealerContact?.whatsapp ?? null,
    contact_email: property.dealerContact?.email ?? null,
  };
}

export function normalizeJustdialLead(payload: Record<string, unknown>): PortalLeadInput | null {
  const externalLeadId = String(payload.jd_lead_id || payload.leadid || payload.id || "").trim();
  const name = String(payload.cname || payload.name || "").trim();
  const mobile = String(payload.mobile || payload.phone || "").replace(/\D/g, "");
  if (!externalLeadId || !name || mobile.length < 10) return null;
  return {
    externalLeadId,
    name,
    mobile,
    email: payload.email ? String(payload.email) : null,
    message: payload.enquiry ? String(payload.enquiry) : null,
    intent: "buy",
    preferredLocation: payload.area ? String(payload.area) : null,
    budgetMax: null,
    externalListingId: payload.ref_id ? String(payload.ref_id) : null,
    raw: payload,
  };
}
