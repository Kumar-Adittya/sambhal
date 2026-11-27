import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { getDealerContext } from "@/lib/session";

export async function GET() {
  await ensureSeeded();
  const { account } = await getDealerContext();
  const microsite = await sqlOne(`select * from microsite_settings where account_id=$1`, [
    account.id,
  ]);
  const templates = await sql(`select * from microsite_templates order by id`);
  return NextResponse.json({ microsite, templates });
}

export async function PATCH(request: Request) {
  await ensureSeeded();
  const { account } = await getDealerContext();
  const body = (await request.json()) as Record<string, unknown>;

  // Template switch updates template_id only — never deletes listings
  const microsite = await sqlOne(
    `update microsite_settings set
      template_id = coalesce($2, template_id),
      logo_url = coalesce($3, logo_url),
      primary_color = coalesce($4, primary_color),
      accent_color = coalesce($5, accent_color),
      banner_images = coalesce($6, banner_images),
      contact_phone = coalesce($7, contact_phone),
      contact_email = coalesce($8, contact_email),
      contact_whatsapp = coalesce($9, contact_whatsapp),
      sections = coalesce($10, sections),
      hero_title = coalesce($11, hero_title),
      hero_subtitle = coalesce($12, hero_subtitle),
      about_text = coalesce($13, about_text),
      why_choose_us = coalesce($14, why_choose_us),
      testimonials = coalesce($15, testimonials),
      seo_title = coalesce($16, seo_title),
      seo_description = coalesce($17, seo_description),
      published = coalesce($18, published),
      updated_at = now()
     where account_id=$1
     returning *`,
    [
      account.id,
      body.template_id ?? null,
      body.logo_url ?? null,
      body.primary_color ?? null,
      body.accent_color ?? null,
      Array.isArray(body.banner_images) ? body.banner_images : null,
      body.contact_phone ?? null,
      body.contact_email ?? null,
      body.contact_whatsapp ?? null,
      body.sections ? JSON.stringify(body.sections) : null,
      body.hero_title ?? null,
      body.hero_subtitle ?? null,
      body.about_text ?? null,
      Array.isArray(body.why_choose_us) ? body.why_choose_us : null,
      body.testimonials ? JSON.stringify(body.testimonials) : null,
      body.seo_title ?? null,
      body.seo_description ?? null,
      typeof body.published === "boolean" ? body.published : null,
    ],
  );

  revalidatePath("/portal/microsite");
  revalidatePath(`/site/${account.slug}`);
  return NextResponse.json({ microsite });
}
