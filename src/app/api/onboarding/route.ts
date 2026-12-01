import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { getApiDealerContext } from "@/lib/session";

export async function GET() {
  await ensureSeeded();
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account, profile } = _apiCtx;
  const [config, wa, microsite, listingCount] = await Promise.all([
    sqlOne(`select * from account_config where account_id=$1`, [account.id]),
    sqlOne(
      `select connection_status, display_number, welcome_message, auto_replies,
              lead_qualification, appointment_booking, callback_management,
              quotation_automation, human_handover_pause_minutes
       from account_wa where account_id=$1`,
      [account.id],
    ),
    sqlOne(`select * from microsite_settings where account_id=$1`, [account.id]),
    sqlOne<{ c: number }>(`select count(*)::int as c from listings where account_id=$1`, [
      account.id,
    ]),
  ]);
  return NextResponse.json({
    account,
    profile,
    config,
    wa,
    microsite,
    listing_count: listingCount?.c ?? 0,
    step: profile?.onboarding_step ?? 1,
  });
}

export async function POST(request: Request) {
  await ensureSeeded();
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account } = _apiCtx;
  const body = (await request.json()) as Record<string, unknown>;
  const step = Number(body.step ?? 1);
  const complete = Boolean(body.complete);

  if (body.profile && typeof body.profile === "object") {
    const p = body.profile as Record<string, unknown>;
    await sql(
      `update dealer_profiles set
        business_name = coalesce($2, business_name),
        owner_name = coalesce($3, owner_name),
        mobile = coalesce($4, mobile),
        whatsapp_number = coalesce($5, whatsapp_number),
        email = coalesce($6, email),
        business_address = coalesce($7, business_address),
        city = coalesce($8, city),
        description = coalesce($9, description),
        maps_url = coalesce($10, maps_url),
        updated_at = now()
       where account_id = $1`,
      [
        account.id,
        p.business_name ?? null,
        p.owner_name ?? null,
        p.mobile ?? null,
        p.whatsapp_number ?? null,
        p.email ?? null,
        p.business_address ?? null,
        p.city ?? null,
        p.description ?? null,
        p.maps_url ?? null,
      ],
    );
  }

  if (body.config && typeof body.config === "object") {
    const c = body.config as Record<string, unknown>;
    await sql(
      `insert into account_config (account_id, business_type, property_segments, listing_intents, cities_served, localities_served, languages, categories)
       values ($1,$2,$3,$4,$5,$6,$7,$8)
       on conflict (account_id) do update set
         business_type = coalesce(excluded.business_type, account_config.business_type),
         property_segments = coalesce(excluded.property_segments, account_config.property_segments),
         listing_intents = coalesce(excluded.listing_intents, account_config.listing_intents),
         cities_served = coalesce(excluded.cities_served, account_config.cities_served),
         localities_served = coalesce(excluded.localities_served, account_config.localities_served),
         languages = coalesce(excluded.languages, account_config.languages),
         categories = coalesce(excluded.categories, account_config.categories),
         updated_at = now()`,
      [
        account.id,
        c.business_type ?? null,
        Array.isArray(c.property_segments) ? c.property_segments : null,
        Array.isArray(c.listing_intents) ? c.listing_intents : null,
        Array.isArray(c.cities_served) ? c.cities_served : null,
        Array.isArray(c.localities_served) ? c.localities_served : null,
        Array.isArray(c.languages) ? c.languages : null,
        Array.isArray(c.categories) ? c.categories : null,
      ],
    );
  }

  if (body.wa && typeof body.wa === "object") {
    const w = body.wa as Record<string, unknown>;
    await sql(
      `insert into account_wa (account_id, display_number, welcome_message, auto_replies, lead_qualification, appointment_booking, callback_management, quotation_automation, connection_status)
       values ($1,$2,$3,coalesce($4,true),coalesce($5,true),coalesce($6,true),coalesce($7,true),coalesce($8,true),coalesce($9,'disconnected'))
       on conflict (account_id) do update set
         display_number = coalesce(excluded.display_number, account_wa.display_number),
         welcome_message = coalesce(excluded.welcome_message, account_wa.welcome_message),
         auto_replies = coalesce(excluded.auto_replies, account_wa.auto_replies),
         lead_qualification = coalesce(excluded.lead_qualification, account_wa.lead_qualification),
         appointment_booking = coalesce(excluded.appointment_booking, account_wa.appointment_booking),
         callback_management = coalesce(excluded.callback_management, account_wa.callback_management),
         quotation_automation = coalesce(excluded.quotation_automation, account_wa.quotation_automation),
         connection_status = coalesce(excluded.connection_status, account_wa.connection_status),
         updated_at = now()`,
      [
        account.id,
        w.display_number ?? null,
        w.welcome_message ?? null,
        w.auto_replies ?? null,
        w.lead_qualification ?? null,
        w.appointment_booking ?? null,
        w.callback_management ?? null,
        w.quotation_automation ?? null,
        w.connection_status ?? null,
      ],
    );
    // Token never stored from client payload into responses; only write if provided server-side hint
    if (typeof w.access_token === "string" && w.access_token.length > 0) {
      const hint = `${w.access_token.slice(0, 4)}…${w.access_token.slice(-4)}`;
      await sql(
        `insert into wa_credentials (account_id, access_token_encrypted, token_hint)
         values ($1, $2, $3)
         on conflict (account_id) do update set
           access_token_encrypted = excluded.access_token_encrypted,
           token_hint = excluded.token_hint,
           updated_at = now()`,
        [account.id, `enc:${Buffer.from(w.access_token).toString("base64")}`, hint],
      );
    }
  }

  if (body.microsite && typeof body.microsite === "object") {
    const m = body.microsite as Record<string, unknown>;
    await sql(
      `update microsite_settings set
        template_id = coalesce($2, template_id),
        primary_color = coalesce($3, primary_color),
        accent_color = coalesce($4, accent_color),
        hero_title = coalesce($5, hero_title),
        hero_subtitle = coalesce($6, hero_subtitle),
        about_text = coalesce($7, about_text),
        contact_phone = coalesce($8, contact_phone),
        contact_whatsapp = coalesce($9, contact_whatsapp),
        contact_email = coalesce($10, contact_email),
        published = coalesce($11, published),
        updated_at = now()
       where account_id = $1`,
      [
        account.id,
        m.template_id ?? null,
        m.primary_color ?? null,
        m.accent_color ?? null,
        m.hero_title ?? null,
        m.hero_subtitle ?? null,
        m.about_text ?? null,
        m.contact_phone ?? null,
        m.contact_whatsapp ?? null,
        m.contact_email ?? null,
        typeof m.published === "boolean" ? m.published : null,
      ],
    );
  }

  if (body.listing && typeof body.listing === "object") {
    const l = body.listing as Record<string, unknown>;
    if (l.title && l.property_code) {
      await sql(
        `insert into listings (
          account_id, property_code, title, property_type, listing_type, category,
          city, locality, price, bhk, bathrooms, area, description, source, active
        ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,'manual',true)
        on conflict (account_id, property_code) do update set
          title = excluded.title,
          price = excluded.price,
          updated_at = now()`,
        [
          account.id,
          String(l.property_code),
          String(l.title),
          String(l.property_type || "Apartment"),
          String(l.listing_type || "sell"),
          String(l.category || "residential"),
          String(l.city || ""),
          String(l.locality || ""),
          Number(l.price || 0),
          l.bhk != null ? Number(l.bhk) : null,
          l.bathrooms != null ? Number(l.bathrooms) : null,
          l.area != null ? Number(l.area) : null,
          l.description ?? null,
        ],
      );
    }
  }

  await sql(
    `update dealer_profiles set
      onboarding_step = $2,
      onboarding_completed = $3,
      updated_at = now()
     where account_id = $1`,
    [account.id, Math.min(Math.max(step, 1), 6), complete],
  );

  if (complete) {
    await sql(`update accounts set status='active', updated_at=now() where id=$1`, [account.id]);
    // Journey 1: finishing onboarding publishes the microsite and seeds a default brand
    await sql(
      `update microsite_settings set published=true, updated_at=now() where account_id=$1`,
      [account.id],
    );
    const { ensureDefaultBrand } = await import("@/lib/brands");
    await ensureDefaultBrand(account.id);
    revalidatePath(`/site/${account.slug}`);
  }

  revalidatePath("/portal/onboarding");
  revalidatePath("/portal/microsite");
  revalidatePath("/portal");
  return NextResponse.json({ ok: true, step, complete });
}
