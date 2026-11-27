import QRCode from "qrcode";
import { sql, sqlOne } from "@/lib/db";
import { getQrTemplate, isQrTemplateId, type QrTemplateId } from "@/lib/qr-templates";

export function requestOrigin(request: Request) {
  const forwardedHost = request.headers.get("x-forwarded-host");
  const forwardedProto = request.headers.get("x-forwarded-proto") || "https";
  if (forwardedHost) return `${forwardedProto}://${forwardedHost}`;
  const host = request.headers.get("host");
  if (host) {
    const proto = host.includes("localhost") || host.startsWith("127.") ? "http" : "https";
    return `${proto}://${host}`;
  }
  try {
    return new URL(request.url).origin;
  } catch {
    return "http://127.0.0.1:3847";
  }
}

export function toAbsoluteUrl(origin: string, pathOrUrl: string) {
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
  const path = pathOrUrl.startsWith("/") ? pathOrUrl : `/${pathOrUrl}`;
  return `${origin.replace(/\/$/, "")}${path}`;
}

/** Returns a relative path (with ?qr=) when input is relative; absolute when input is absolute. */
export function withQrParam(url: string, qrId: string) {
  try {
    if (/^https?:\/\//i.test(url)) {
      const u = new URL(url);
      u.searchParams.set("qr", qrId);
      return u.toString();
    }
    const u = new URL(url, "http://local.invalid");
    u.searchParams.set("qr", qrId);
    return `${u.pathname}${u.search}${u.hash}`;
  } catch {
    const join = url.includes("?") ? "&" : "?";
    return `${url}${join}qr=${encodeURIComponent(qrId)}`;
  }
}

export function ensureScanAbsoluteUrl(stored: string, qrId: string, origin: string) {
  const withParam = withQrParam(stored, qrId);
  return toAbsoluteUrl(origin, withParam);
}

export async function buildQrDataUrl(target: string, templateId?: string | null) {
  const theme = getQrTemplate(templateId);
  return QRCode.toDataURL(target, {
    margin: 1,
    width: 640,
    color: { dark: theme.accent, light: "#FFFFFF" },
    errorCorrectionLevel: "M",
  });
}

export async function getQrPosterPayload(accountId: string, qrId: string, origin: string) {
  const row = await sqlOne<{
    id: string;
    listing_id: string | null;
    kind: string;
    target_url: string;
    template_id: string;
    scan_count: number;
    enquiry_count: number;
    created_at: string;
    listing_title: string | null;
    listing_code: string | null;
    listing_locality: string | null;
    listing_city: string | null;
    listing_price: number | null;
    listing_type: string | null;
    listing_images: string[] | null;
    business_name: string | null;
    owner_name: string | null;
    mobile: string | null;
    whatsapp_number: string | null;
    email: string | null;
    city: string | null;
    logo_url: string | null;
    primary_color: string | null;
    accent_color: string | null;
    contact_phone: string | null;
    contact_whatsapp: string | null;
    contact_email: string | null;
    hero_title: string | null;
    banner_images: string[] | null;
    slug: string;
  }>(
    `select
       q.id, q.listing_id, q.kind, q.target_url, q.template_id, q.scan_count, q.enquiry_count, q.created_at,
       l.title as listing_title,
       l.property_code as listing_code,
       l.locality as listing_locality,
       l.city as listing_city,
       l.price as listing_price,
       l.listing_type as listing_type,
       l.images as listing_images,
       p.business_name,
       p.owner_name,
       p.mobile,
       p.whatsapp_number,
       p.email,
       p.city,
       coalesce(m.logo_url, p.logo_url) as logo_url,
       m.primary_color,
       m.accent_color,
       m.contact_phone,
       m.contact_whatsapp,
       m.contact_email,
       m.hero_title,
       m.banner_images,
       a.slug
     from property_qr_codes q
     join accounts a on a.id = q.account_id
     join dealer_profiles p on p.account_id = q.account_id
     left join microsite_settings m on m.account_id = q.account_id
     left join listings l on l.id = q.listing_id
     where q.account_id = $1 and q.id = $2`,
    [accountId, qrId],
  );

  if (!row) return null;

  const absolute = ensureScanAbsoluteUrl(row.target_url, row.id, origin);
  const qrDataUrl = await buildQrDataUrl(absolute, row.template_id);

  const propertyImage =
    (row.listing_images && row.listing_images[0]) ||
    (row.banner_images && row.banner_images[0]) ||
    null;

  return {
    qr: {
      id: row.id,
      kind: row.kind,
      template_id: row.template_id,
      target_url: absolute,
      scan_count: row.scan_count,
      enquiry_count: row.enquiry_count,
      created_at: row.created_at,
      listing_id: row.listing_id,
    },
    poster: {
      templateId: (isQrTemplateId(row.template_id) ? row.template_id : "classic") as QrTemplateId,
      kind: row.kind,
      targetUrl: absolute,
      qrDataUrl,
      businessName: row.business_name || "Dealer",
      ownerName: row.owner_name,
      phone: row.contact_phone || row.mobile,
      whatsapp: row.contact_whatsapp || row.whatsapp_number,
      email: row.contact_email || row.email,
      city: row.listing_city || row.city,
      logoUrl: row.logo_url,
      primaryColor: row.primary_color,
      accentColor: row.accent_color,
      listingTitle: row.listing_title,
      listingCode: row.listing_code,
      listingLocality: row.listing_locality,
      listingPrice: row.listing_price,
      listingType: row.listing_type,
      propertyImage,
      heroTitle: row.hero_title,
    },
  };
}

export async function recordQrScan(qrId: string, accountId?: string) {
  if (accountId) {
    await sql(
      `update property_qr_codes
       set scan_count = scan_count + 1
       where id = $1 and account_id = $2`,
      [qrId, accountId],
    );
  } else {
    await sql(`update property_qr_codes set scan_count = scan_count + 1 where id = $1`, [qrId]);
  }
}
