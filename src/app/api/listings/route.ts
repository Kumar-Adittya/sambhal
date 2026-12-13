import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { getApiDealerContext } from "@/lib/session";
import { getListings } from "@/lib/queries";

export async function GET(request: Request) {
  await ensureSeeded();
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account } = _apiCtx;
  const { enforceRateLimit } = await import("@/lib/security/enforce-rate-limit");
  const limited = enforceRateLimit(request, "dealer_api", account.id);
  if (limited) return limited;
  const url = new URL(request.url);
  const q = url.searchParams.get("q") || undefined;
  const limit = url.searchParams.get("limit")
    ? Number(url.searchParams.get("limit"))
    : undefined;
  const offset = url.searchParams.get("offset")
    ? Number(url.searchParams.get("offset"))
    : undefined;
  const listings = await getListings(account.id, { q, limit, offset });
  return NextResponse.json({ listings });
}

export async function POST(request: Request) {
  await ensureSeeded();
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account } = _apiCtx;
  const { enforceRateLimit } = await import("@/lib/security/enforce-rate-limit");
  const limited = enforceRateLimit(request, "dealer_api", account.id);
  if (limited) return limited;
  const body = (await request.json()) as Record<string, unknown>;

  const property_code = String(body.property_code || "").trim();
  const title = String(body.title || "").trim();
  if (!property_code || !title) {
    return NextResponse.json({ error: "property_code and title required" }, { status: 400 });
  }

  const { assertCanCreateListing } = await import("@/lib/billing/entitlements");
  const gate = await assertCanCreateListing(account.id);
  if (!gate.allowed) {
    return NextResponse.json(
      {
        error: gate.reason,
        upgrade_required: true,
        plan: gate.planCode,
        feature: gate.feature,
        limit: gate.limit,
        used: gate.used,
      },
      { status: 402 },
    );
  }

  const { getDefaultBrand } = await import("@/lib/brands");
  const defaultBrand = await getDefaultBrand(account.id);
  const brandId = body.brand_id ? String(body.brand_id) : defaultBrand?.id || null;
  const projectId = body.project_id ? String(body.project_id) : null;

  const duplicate = await sqlOne<{ id: string; title: string }>(
    `select id, title from listings where account_id=$1 and lower(property_code)=lower($2) limit 1`,
    [account.id, property_code],
  );
  if (duplicate) {
    return NextResponse.json(
      {
        error: `Code ${property_code} is already used by ‘${duplicate.title}’. Use another code.`,
        code: "duplicate_property_code",
        existing_id: duplicate.id,
      },
      { status: 409 },
    );
  }

  let row;
  try {
    row = await sqlOne(
      `insert into listings (
        account_id, property_code, title, property_type, listing_type, category,
        city, locality, address, price, negotiable, bhk, bathrooms, area, area_unit,
        carpet_area, builtup_area, furnishing, floor_no, total_floors, amenities,
        description, images, video_url, availability, featured, source, active,
        brand_id, project_id, state, pincode
      ) values (
        $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,'manual',$27,$28,$29,$30,$31
      ) returning *`,
      [
        account.id,
        property_code,
        title,
        String(body.property_type || "Apartment"),
        String(body.listing_type || "buy"),
        String(body.category || "residential"),
        String(body.city || ""),
        String(body.locality || ""),
        body.address ?? null,
        Number(body.price || 0),
        body.negotiable !== false,
        body.bhk != null ? Number(body.bhk) : null,
        body.bathrooms != null ? Number(body.bathrooms) : null,
        body.area != null ? Number(body.area) : null,
        body.area_unit ?? "sqft",
        body.carpet_area != null ? Number(body.carpet_area) : null,
        body.builtup_area != null ? Number(body.builtup_area) : null,
        body.furnishing ?? null,
        body.floor_no ?? null,
        body.total_floors != null ? Number(body.total_floors) : null,
        Array.isArray(body.amenities) ? body.amenities : [],
        body.description ?? null,
        Array.isArray(body.images) ? body.images : [],
        body.video_url ?? null,
        String(body.availability || "available"),
        Boolean(body.featured),
        body.active !== false,
        brandId,
        projectId,
        body.state ? String(body.state) : null,
        body.pincode ? String(body.pincode) : null,
      ],
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (/unique|duplicate|23505/i.test(message)) {
      return NextResponse.json(
        {
          error: `Code ${property_code} is already used. Use another code.`,
          code: "duplicate_property_code",
        },
        { status: 409 },
      );
    }
    throw error;
  }

  if (row?.id) {
    const { syncListingMedia, applySanitizedListingMedia } = await import("@/lib/storage/listing-media-sync");
    const listingId = String(row.id);
    try {
      const clean = await syncListingMedia({ id: account.id, slug: account.slug }, listingId, body);
      if (await applySanitizedListingMedia(account.id, listingId, body, clean)) {
        if (clean.images) row.images = clean.images;
        if (clean.video_url !== undefined) row.video_url = clean.video_url || null;
      }
    } catch (error) {
      // The property is saved; files stay in the unassigned folder and are retried on the next save.
      console.error("[listings] media sync failed", error instanceof Error ? error.message : error);
    }
  }

  revalidatePath("/portal/properties");
  revalidatePath("/portal");
  return NextResponse.json({ listing: row }, { status: 201 });
}

export async function PATCH(request: Request) {
  // Bulk publish helpers via query: ?id=&active=
  await ensureSeeded();
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account } = _apiCtx;
  const body = (await request.json()) as { id?: string; active?: boolean; availability?: string };
  if (!body.id) return NextResponse.json({ error: "id required" }, { status: 400 });

  await sql(
    `update listings set
      active = coalesce($3, active),
      availability = coalesce($4, availability),
      updated_at = now()
     where account_id=$1 and id=$2`,
    [account.id, body.id, typeof body.active === "boolean" ? body.active : null, body.availability ?? null],
  );

  revalidatePath("/portal/properties");
  return NextResponse.json({ ok: true });
}
