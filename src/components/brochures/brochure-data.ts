import { headers } from "next/headers";
import { sql, sqlOne } from "@/lib/db";
import { getMicrosite } from "@/lib/queries";
import type { DealerProfile, PublicDealer } from "@/lib/types";
import type { BrochureDealer, BrochureListing } from "./brochure-model";

/** Read-only loaders for the brochure screens. No writes happen here. */

export async function requestOrigin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") || h.get("host") || "";
  const proto = h.get("x-forwarded-proto") || (host.startsWith("localhost") ? "http" : "https");
  return host ? `${proto}://${host}` : "";
}

const LISTING_COLS = `l.id, l.property_code, l.title, l.property_type, l.listing_type, l.category, l.city, l.locality,
  l.address, l.state, l.pincode, l.lat, l.lng, l.price, l.negotiable, l.bhk, l.bathrooms, l.area, l.area_unit,
  l.carpet_area, l.builtup_area, l.furnishing, l.floor_no, l.total_floors, l.amenities, l.description, l.images,
  l.availability, p.name as project_name`;

export async function brochureListings(accountId: string) {
  return sql<BrochureListing>(
    `select ${LISTING_COLS}
     from listings l left join projects p on p.id = l.project_id
     where l.account_id = $1 and l.active = true
     order by l.updated_at desc`,
    [accountId],
  );
}

export async function brochureListing(accountId: string, listingId: string) {
  return sqlOne<BrochureListing>(
    `select ${LISTING_COLS}
     from listings l left join projects p on p.id = l.project_id
     where l.account_id = $1 and l.id = $2`,
    [accountId, listingId],
  );
}

export async function portalDealer(
  account: { id: string; slug: string },
  profile: DealerProfile | null,
): Promise<{ dealer: BrochureDealer; accent: string | null; published: boolean }> {
  const ms = await getMicrosite(account.id);
  const origin = await requestOrigin();
  const phone = ms?.contact_phone || profile?.mobile || "";
  return {
    dealer: {
      business_name: profile?.business_name || "Your agency",
      owner_name: profile?.owner_name || "",
      phone,
      whatsapp: ms?.contact_whatsapp || profile?.whatsapp_number || phone,
      email: ms?.contact_email || profile?.email || "",
      office: profile?.business_address || "",
      maps_url: profile?.maps_url || null,
      logo_url: ms?.logo_url || profile?.logo_url || null,
      website: ms?.published && origin ? `${origin}/site/${account.slug}` : null,
      city: profile?.city || null,
    },
    accent: ms?.primary_color || null,
    published: Boolean(ms?.published),
  };
}

export async function publicDealer(d: PublicDealer): Promise<BrochureDealer> {
  const origin = await requestOrigin();
  const phone = d.contact_phone || d.mobile || "";
  return {
    business_name: d.business_name,
    owner_name: d.owner_name,
    phone,
    whatsapp: d.contact_whatsapp || d.whatsapp_number || phone,
    email: d.contact_email || d.email || "",
    office: d.business_address || "",
    maps_url: d.maps_url,
    logo_url: d.logo_url,
    website: origin ? `${origin}/site/${d.slug}` : null,
    city: d.city,
  };
}
