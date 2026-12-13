import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { getApiDealerContext } from "@/lib/session";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  await ensureSeeded();
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account } = _apiCtx;
  const { id } = await params;
  const listing = await sqlOne(`select * from listings where account_id=$1 and id=$2`, [
    account.id,
    id,
  ]);
  if (!listing) return NextResponse.json({ error: "not found" }, { status: 404 });
  const { listingAttachments } = await import("@/lib/storage/listing-media-sync");
  const attachments = await listingAttachments(account.id, id).catch(() => ({ floor_plans: [], documents: [] }));
  return NextResponse.json({ listing, ...attachments });
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  await ensureSeeded();
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account } = _apiCtx;
  const { id } = await params;
  const body = (await request.json()) as Record<string, unknown>;

  const existing = await sqlOne(`select id from listings where account_id=$1 and id=$2`, [
    account.id,
    id,
  ]);
  if (!existing) return NextResponse.json({ error: "not found" }, { status: 404 });

  // Explicit null/"" from the client clears the column; omitted keys keep the prior value.
  const has = (key: string) => Object.prototype.hasOwnProperty.call(body, key);
  const textOrKeep = (key: string) => {
    if (!has(key)) return undefined;
    const v = body[key];
    if (v == null) return null;
    const s = String(v).trim();
    return s === "" ? null : s;
  };
  const numOrKeep = (key: string) => {
    if (!has(key)) return undefined;
    if (body[key] == null || body[key] === "") return null;
    return Number(body[key]);
  };

  if (has("property_code")) {
    const code = String(body.property_code || "").trim();
    if (code) {
      const duplicate = await sqlOne<{ id: string; title: string }>(
        `select id, title from listings
         where account_id=$1 and lower(property_code)=lower($2) and id<>$3::uuid
         limit 1`,
        [account.id, code, id],
      );
      if (duplicate) {
        return NextResponse.json(
          {
            error: `Code ${code} is already used by ‘${duplicate.title}’. Use another code.`,
            code: "duplicate_property_code",
            existing_id: duplicate.id,
          },
          { status: 409 },
        );
      }
    }
  }

  const listing = await sqlOne(
    `update listings set
      title = case when $3::boolean then $4 else title end,
      property_type = case when $5::boolean then $6 else property_type end,
      listing_type = case when $7::boolean then $8 else listing_type end,
      category = case when $9::boolean then $10 else category end,
      city = case when $11::boolean then $12 else city end,
      locality = case when $13::boolean then $14 else locality end,
      address = case when $15::boolean then $16 else address end,
      price = case when $17::boolean then $18 else price end,
      negotiable = case when $19::boolean then $20 else negotiable end,
      bhk = case when $21::boolean then $22 else bhk end,
      bathrooms = case when $23::boolean then $24 else bathrooms end,
      area = case when $25::boolean then $26 else area end,
      area_unit = case when $27::boolean then $28 else area_unit end,
      carpet_area = case when $29::boolean then $30 else carpet_area end,
      builtup_area = case when $31::boolean then $32 else builtup_area end,
      furnishing = case when $33::boolean then $34 else furnishing end,
      floor_no = case when $35::boolean then $36 else floor_no end,
      total_floors = case when $37::boolean then $38 else total_floors end,
      amenities = case when $39::boolean then $40::text[] else amenities end,
      description = case when $41::boolean then $42 else description end,
      images = case when $43::boolean then $44::text[] else images end,
      video_url = case when $45::boolean then $46 else video_url end,
      availability = case when $47::boolean then $48 else availability end,
      featured = case when $49::boolean then $50 else featured end,
      active = case when $51::boolean then $52 else active end,
      brand_id = case when $53::boolean then $54::uuid else brand_id end,
      project_id = case when $55::boolean then $56::uuid else project_id end,
      state = case when $57::boolean then $58 else state end,
      pincode = case when $59::boolean then $60 else pincode end,
      property_code = case when $61::boolean then $62 else property_code end,
      updated_at = now()
     where account_id=$1 and id=$2
     returning *`,
    [
      account.id,
      id,
      has("title"),
      textOrKeep("title") ?? null,
      has("property_type"),
      textOrKeep("property_type") ?? null,
      has("listing_type"),
      textOrKeep("listing_type") ?? null,
      has("category"),
      textOrKeep("category") ?? null,
      has("city"),
      textOrKeep("city") ?? null,
      has("locality"),
      textOrKeep("locality") ?? null,
      has("address"),
      textOrKeep("address") ?? null,
      has("price"),
      numOrKeep("price"),
      has("negotiable"),
      typeof body.negotiable === "boolean" ? body.negotiable : null,
      has("bhk"),
      numOrKeep("bhk"),
      has("bathrooms"),
      numOrKeep("bathrooms"),
      has("area"),
      numOrKeep("area"),
      has("area_unit"),
      textOrKeep("area_unit") ?? null,
      has("carpet_area"),
      numOrKeep("carpet_area"),
      has("builtup_area"),
      numOrKeep("builtup_area"),
      has("furnishing"),
      textOrKeep("furnishing") ?? null,
      has("floor_no"),
      textOrKeep("floor_no") ?? null,
      has("total_floors"),
      numOrKeep("total_floors"),
      has("amenities"),
      Array.isArray(body.amenities) ? body.amenities : [],
      has("description"),
      textOrKeep("description") ?? null,
      has("images"),
      Array.isArray(body.images) ? body.images : [],
      has("video_url"),
      textOrKeep("video_url") ?? null,
      has("availability"),
      textOrKeep("availability") ?? null,
      has("featured"),
      typeof body.featured === "boolean" ? body.featured : null,
      has("active"),
      typeof body.active === "boolean" ? body.active : null,
      has("brand_id"),
      body.brand_id ? String(body.brand_id) : null,
      has("project_id"),
      body.project_id ? String(body.project_id) : null,
      has("state"),
      textOrKeep("state") ?? null,
      has("pincode"),
      textOrKeep("pincode") ?? null,
      has("property_code"),
      textOrKeep("property_code") ?? null,
    ],
  );

  let mediaError: string | null = null;
  if (listing) {
    const { syncListingMedia, applySanitizedListingMedia } = await import("@/lib/storage/listing-media-sync");
    try {
      const clean = await syncListingMedia({ id: account.id, slug: account.slug }, id, body);
      if (await applySanitizedListingMedia(account.id, id, body, clean)) {
        if (clean.images) listing.images = clean.images;
        if (clean.video_url !== undefined) listing.video_url = clean.video_url || null;
      }
    } catch (error) {
      mediaError = "Saved, but some files couldn't be filed. Save again to retry.";
      console.error("[listings] media sync failed", error instanceof Error ? error.message : error);
    }
  }

  revalidatePath("/portal/properties");
  revalidatePath(`/portal/properties/${id}`);
  return NextResponse.json({ listing, ...(mediaError ? { media_warning: mediaError } : {}) });
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  await ensureSeeded();
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account } = _apiCtx;
  const { id } = await params;
  const deleted = await sql(`delete from listings where account_id=$1 and id=$2 returning id`, [account.id, id]);
  if (deleted.length) {
    const { deleteListingMedia } = await import("@/lib/storage/listing-media-sync");
    await deleteListingMedia(account.id, id).catch((error) =>
      console.error("[listings] media cleanup failed", error instanceof Error ? error.message : error),
    );
  }
  revalidatePath("/portal/properties");
  return NextResponse.json({ ok: true });
}
