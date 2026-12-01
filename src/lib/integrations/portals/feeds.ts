import { createHash } from "node:crypto";
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { getPortalAdapter } from "./registry";
import type { PortalCode, PortalPropertyPayload } from "./types";
import { isPortalCode } from "./types";

function escapeXml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function csvEscape(value: string) {
  if (/[",\n\r]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}

export function validateFeedPayloads(payloads: PortalPropertyPayload[]) {
  const issues: { listingId: string; field: string; message: string }[] = [];
  for (const p of payloads) {
    if (!p.title?.trim()) issues.push({ listingId: p.listingId, field: "title", message: "Title required" });
    if (!p.city?.trim()) issues.push({ listingId: p.listingId, field: "city", message: "City required" });
    if (!p.locality?.trim())
      issues.push({ listingId: p.listingId, field: "locality", message: "Locality required" });
    if (!(p.price > 0)) issues.push({ listingId: p.listingId, field: "price", message: "Price must be > 0" });
    if (!p.propertyCode?.trim())
      issues.push({ listingId: p.listingId, field: "propertyCode", message: "Property code required" });
  }
  return { ok: issues.length === 0, issues };
}

export function buildXmlFeed(input: {
  portalCode: PortalCode;
  accountSlug: string;
  payloads: PortalPropertyPayload[];
  externalIds?: Record<string, string | null>;
}) {
  const items = input.payloads
    .map((p) => {
      const ext = input.externalIds?.[p.listingId] || p.propertyCode;
      return `  <property>
    <external_id>${escapeXml(String(ext))}</external_id>
    <property_code>${escapeXml(p.propertyCode)}</property_code>
    <title>${escapeXml(p.title)}</title>
    <property_type>${escapeXml(p.propertyType)}</property_type>
    <listing_type>${escapeXml(p.listingType)}</listing_type>
    <city>${escapeXml(p.city)}</city>
    <locality>${escapeXml(p.locality)}</locality>
    <address>${escapeXml(p.address || "")}</address>
    <price>${p.price}</price>
    <bhk>${p.bhk ?? ""}</bhk>
    <bathrooms>${p.bathrooms ?? ""}</bathrooms>
    <area>${p.area ?? ""}</area>
    <furnishing>${escapeXml(p.furnishing || "")}</furnishing>
    <availability>${escapeXml(p.availability)}</availability>
    <description>${escapeXml(p.description || "")}</description>
    <images>${(p.images || []).map((u) => `<url>${escapeXml(u)}</url>`).join("")}</images>
  </property>`;
    })
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<sambhal_portal_feed portal="${escapeXml(input.portalCode)}" account="${escapeXml(input.accountSlug)}" generated_at="${new Date().toISOString()}" claim="authorized_export_not_published">
${items}
</sambhal_portal_feed>
`;
}

export function buildCsvFeed(payloads: PortalPropertyPayload[], externalIds?: Record<string, string | null>) {
  const columns = [
    "external_id",
    "property_code",
    "title",
    "property_type",
    "listing_type",
    "city",
    "locality",
    "address",
    "price",
    "bhk",
    "bathrooms",
    "area",
    "furnishing",
    "availability",
    "description",
  ];
  const lines = [columns.join(",")];
  for (const p of payloads) {
    const ext = externalIds?.[p.listingId] || p.propertyCode;
    const row = [
      ext,
      p.propertyCode,
      p.title,
      p.propertyType,
      p.listingType,
      p.city,
      p.locality,
      p.address || "",
      String(p.price),
      p.bhk == null ? "" : String(p.bhk),
      p.bathrooms == null ? "" : String(p.bathrooms),
      p.area == null ? "" : String(p.area),
      p.furnishing || "",
      p.availability,
      p.description || "",
    ].map((v) => csvEscape(String(v)));
    lines.push(row.join(","));
  }
  return `${lines.join("\n")}\n`;
}

export async function generatePortalFeed(input: {
  accountId: string;
  accountSlug: string;
  portalCode: PortalCode;
  format: "xml" | "csv";
  listingIds?: string[];
  actorUserId?: string | null;
}) {
  await ensureSeeded();
  if (!isPortalCode(input.portalCode)) return { ok: false as const, error: "invalid_portal" };

  const adapter = getPortalAdapter(input.portalCode);
  const params: unknown[] = [input.accountId];
  let listingSql = `select * from listings where account_id=$1 and active=true`;
  if (input.listingIds?.length) {
    params.push(input.listingIds);
    listingSql += ` and id = any($${params.length}::uuid[])`;
  }
  listingSql += ` order by property_code asc limit 200`;

  const listings = await sql<Record<string, unknown>>(listingSql, params);
  const profile = await sqlOne<{
    business_name: string | null;
    owner_name: string | null;
    mobile: string | null;
    whatsapp_number: string | null;
  }>(`select business_name, owner_name, mobile, whatsapp_number from dealer_profiles where account_id=$1`, [
    input.accountId,
  ]);

  const payloads: PortalPropertyPayload[] = listings.map((l) =>
    ({
      listingId: String(l.id),
      propertyCode: String(l.property_code),
      title: String(l.title),
      propertyType: String(l.property_type),
      listingType: String(l.listing_type),
      category: String(l.category),
      city: String(l.city),
      locality: String(l.locality),
      address: (l.address as string) || null,
      price: Number(l.price),
      negotiable: Boolean(l.negotiable),
      bhk: l.bhk == null ? null : Number(l.bhk),
      bathrooms: l.bathrooms == null ? null : Number(l.bathrooms),
      area: l.area == null ? null : Number(l.area),
      areaUnit: (l.area_unit as string) || null,
      furnishing: (l.furnishing as string) || null,
      description: (l.description as string) || null,
      images: (l.images as string[]) || [],
      amenities: (l.amenities as string[]) || [],
      availability: String(l.availability),
      dealerContact: {
        businessName: profile?.business_name,
        ownerName: profile?.owner_name,
        phone: profile?.mobile,
        whatsapp: profile?.whatsapp_number,
      },
    }) as PortalPropertyPayload,
  );

  // Run through portal mapper for portal-specific shape preview (export still uses common feed).
  const mapped = payloads.map((p) => adapter.mapProperty(p));
  const validation = validateFeedPayloads(payloads);

  const externalRows = await sql<{ listing_id: string; external_listing_id: string | null }>(
    `select listing_id, external_listing_id from portal_listings
     where account_id=$1 and portal_code=$2`,
    [input.accountId, input.portalCode],
  );
  const externalIds: Record<string, string | null> = {};
  for (const r of externalRows) externalIds[r.listing_id] = r.external_listing_id;

  const body =
    input.format === "xml"
      ? buildXmlFeed({
          portalCode: input.portalCode,
          accountSlug: input.accountSlug,
          payloads,
          externalIds,
        })
      : buildCsvFeed(payloads, externalIds);

  const checksum = createHash("sha256").update(body).digest("hex").slice(0, 24);
  const row = await sqlOne<{ id: string }>(
    `insert into portal_feed_exports
      (account_id, portal_code, format, listing_ids, validation_ok, validation_issues, byte_size, checksum, demo, created_by)
     values ($1,$2,$3,$4::jsonb,$5,$6::jsonb,$7,$8,true,$9)
     returning id`,
    [
      input.accountId,
      input.portalCode,
      input.format,
      JSON.stringify(payloads.map((p) => p.listingId)),
      validation.ok,
      JSON.stringify(validation.issues),
      Buffer.byteLength(body, "utf8"),
      checksum,
      input.actorUserId ?? null,
    ],
  );

  await sql(
    `insert into portal_sync_logs
      (account_id, portal_code, action, status, request_meta, response_meta)
     values ($1,$2,$3,'demo',$4::jsonb,$5::jsonb)`,
    [
      input.accountId,
      input.portalCode,
      `feed_export_${input.format}`,
      JSON.stringify({ listing_count: payloads.length }),
      JSON.stringify({
        feed_id: row?.id,
        checksum,
        validation_ok: validation.ok,
        publication_claim: "authorized_export_not_published",
        mapped_preview_count: mapped.length,
      }),
    ],
  );

  return {
    ok: true as const,
    feed_id: row?.id,
    format: input.format,
    body,
    content_type: input.format === "xml" ? "application/xml; charset=utf-8" : "text/csv; charset=utf-8",
    filename: `sambhal-${input.portalCode}-feed-${checksum}.${input.format}`,
    validation,
    checksum,
    listing_count: payloads.length,
    publication_claim: "authorized_export_not_published" as const,
  };
}

export async function listFeedHistory(accountId: string, limit = 30) {
  await ensureSeeded();
  return sql<{
    id: string;
    portal_code: string;
    format: string;
    validation_ok: boolean;
    byte_size: number;
    checksum: string | null;
    demo: boolean;
    created_at: string;
  }>(
    `select id, portal_code, format, validation_ok, byte_size, checksum, demo, created_at
     from portal_feed_exports
     where account_id=$1
     order by created_at desc
     limit $2`,
    [accountId, limit],
  );
}
