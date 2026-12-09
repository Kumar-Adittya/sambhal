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

  const listing = await sqlOne(
    `update listings set
      title = coalesce($3, title),
      property_type = coalesce($4, property_type),
      listing_type = coalesce($5, listing_type),
      category = coalesce($6, category),
      city = coalesce($7, city),
      locality = coalesce($8, locality),
      address = coalesce($9, address),
      price = coalesce($10, price),
      negotiable = coalesce($11, negotiable),
      bhk = coalesce($12, bhk),
      bathrooms = coalesce($13, bathrooms),
      area = coalesce($14, area),
      area_unit = coalesce($15, area_unit),
      carpet_area = coalesce($16, carpet_area),
      builtup_area = coalesce($17, builtup_area),
      furnishing = coalesce($18, furnishing),
      floor_no = coalesce($19, floor_no),
      total_floors = coalesce($20, total_floors),
      amenities = coalesce($21, amenities),
      description = coalesce($22, description),
      images = coalesce($23, images),
      video_url = coalesce($24, video_url),
      availability = coalesce($25, availability),
      featured = coalesce($26, featured),
      active = coalesce($27, active),
      brand_id = coalesce($28::uuid, brand_id),
      project_id = coalesce($29::uuid, project_id),
      state = coalesce($30, state),
      pincode = coalesce($31, pincode),
      updated_at = now()
     where account_id=$1 and id=$2
     returning *`,
    [
      account.id,
      id,
      body.title ?? null,
      body.property_type ?? null,
      body.listing_type ?? null,
      body.category ?? null,
      body.city ?? null,
      body.locality ?? null,
      body.address ?? null,
      body.price != null ? Number(body.price) : null,
      typeof body.negotiable === "boolean" ? body.negotiable : null,
      body.bhk != null ? Number(body.bhk) : null,
      body.bathrooms != null ? Number(body.bathrooms) : null,
      body.area != null ? Number(body.area) : null,
      body.area_unit ?? null,
      body.carpet_area != null ? Number(body.carpet_area) : null,
      body.builtup_area != null ? Number(body.builtup_area) : null,
      body.furnishing ?? null,
      body.floor_no ?? null,
      body.total_floors != null ? Number(body.total_floors) : null,
      Array.isArray(body.amenities) ? body.amenities : null,
      body.description ?? null,
      Array.isArray(body.images) ? body.images : null,
      body.video_url ?? null,
      body.availability ?? null,
      typeof body.featured === "boolean" ? body.featured : null,
      typeof body.active === "boolean" ? body.active : null,
      body.brand_id ? String(body.brand_id) : null,
      body.project_id ? String(body.project_id) : null,
      body.state ? String(body.state) : null,
      body.pincode ? String(body.pincode) : null,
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
