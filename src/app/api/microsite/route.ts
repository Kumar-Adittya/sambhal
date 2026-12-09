import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { getApiDealerContext } from "@/lib/session";

function asTextArray(value: unknown) {
  if (!Array.isArray(value)) return null;
  return `{${value
    .map((item) => String(item).replace(/\\/g, "\\\\").replace(/"/g, '\\"'))
    .map((item) => `"${item}"`)
    .join(",")}}`;
}

export async function GET() {
  await ensureSeeded();
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account } = _apiCtx;
  const microsite = await sqlOne(`select * from microsite_settings where account_id=$1`, [
    account.id,
  ]);
  const templates = await sql(`select * from microsite_templates order by id`);
  return NextResponse.json({ microsite, templates });
}

export async function PATCH(request: Request) {
  await ensureSeeded();
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account } = _apiCtx;
  const body = (await request.json()) as Record<string, unknown>;

  const bannerImages = asTextArray(body.banner_images);
  const whyChooseUs = asTextArray(body.why_choose_us);

  // Template switch updates presentation only — never deletes listings
  const microsite = await sqlOne(
    `update microsite_settings set
      template_id = coalesce($2, template_id),
      logo_url = coalesce($3, logo_url),
      primary_color = coalesce($4, primary_color),
      accent_color = coalesce($5, accent_color),
      banner_images = coalesce($6::text[], banner_images),
      contact_phone = coalesce($7, contact_phone),
      contact_email = coalesce($8, contact_email),
      contact_whatsapp = coalesce($9, contact_whatsapp),
      sections = coalesce($10::jsonb, sections),
      hero_title = coalesce($11, hero_title),
      hero_subtitle = coalesce($12, hero_subtitle),
      about_text = coalesce($13, about_text),
      why_choose_us = coalesce($14::text[], why_choose_us),
      testimonials = coalesce($15::jsonb, testimonials),
      seo_title = coalesce($16, seo_title),
      seo_description = coalesce($17, seo_description),
      published = coalesce($18, published),
      updated_at = now()
     where account_id=$1
     returning *`,
    [
      account.id,
      body.template_id ?? null,
      body.clear_logo ? null : body.logo_url ?? null,
      body.primary_color ?? null,
      body.accent_color ?? null,
      bannerImages,
      body.contact_phone ?? null,
      body.contact_email ?? null,
      body.contact_whatsapp ?? null,
      body.sections ? JSON.stringify(body.sections) : null,
      body.hero_title ?? null,
      body.hero_subtitle ?? null,
      body.about_text ?? null,
      whyChooseUs,
      body.testimonials ? JSON.stringify(body.testimonials) : null,
      body.seo_title ?? null,
      body.seo_description ?? null,
      typeof body.published === "boolean" ? body.published : null,
    ],
  );

  if (typeof body.favicon_url === "string") {
    await sql(`update microsite_settings set favicon_url = $2 where account_id=$1`, [
      account.id,
      body.favicon_url.trim() || null,
    ]);
  }

  if (body.clear_logo) {
    await sql(`update microsite_settings set logo_url = null where account_id=$1`, [
      account.id,
    ]);
  }

  // File uploaded images under tenants/<slug>/microsites/main/… and delete replaced ones.
  try {
    const { syncMicrositeMedia } = await import("@/lib/storage/microsite-media-sync");
    await syncMicrositeMedia({ id: account.id, slug: account.slug }, body);
  } catch (error) {
    console.error("[microsite] media sync failed", error instanceof Error ? error.message : error);
  }

  revalidatePath("/portal/microsite");
  revalidatePath(`/site/${account.slug}`);
  const fresh = await sqlOne(`select * from microsite_settings where account_id=$1`, [account.id]);
  return NextResponse.json({ microsite: fresh ?? microsite });
}
