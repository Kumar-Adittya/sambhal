/**
 * Aravali Crest Realty: a fully populated agency account for product
 * walkthroughs (Gurugram market).
 *
 * - Local dev (PGlite): created on startup by ensureSeeded().
 * - Any other Postgres: run `npm run seed:walkthrough` (see scripts/seed-walkthrough.ts).
 *
 * Safety:
 * - is_demo=false on purpose, so the app does not add its own demo banner or
 *   off-city demo enquiries. WhatsApp stays disconnected, customer-facing
 *   automations are switched off and every phone number is fictional
 *   (+91 0xxxx), so nothing can reach a real person.
 * - Re-running only rebuilds the account whose slug AND owner email match;
 *   any other account is never touched.
 */
import { randomBytes } from "node:crypto";
import { sql, sqlOne } from "@/lib/db";
import { hashPassword } from "@/lib/password";
import { DEFAULT_SCORING_RULES } from "@/lib/scoring";
import { sourceLabel } from "@/lib/ui-format";
import {
  WT_BRANDS,
  WT_BUSINESS,
  WT_CITY,
  WT_CONVERSATIONS,
  WT_IMG,
  WT_LEADS,
  WT_LISTINGS,
  WT_OFFICE_PHONE,
  WT_OWNER_EMAIL,
  WT_PROJECTS,
  WT_QUICK_REPLIES,
  WT_SLUG,
  WT_STATE,
  WT_TEAM,
  type AgentKey,
} from "@/lib/demo/walkthrough-data";

export { WT_SLUG, WT_OWNER_EMAIL } from "@/lib/demo/walkthrough-data";

/** Local-only default; remote runs must pass WALKTHROUGH_PASSWORD. */
export const WT_LOCAL_PASSWORD = "Aravali@2026";

const IST_OFFSET_MS = 330 * 60 * 1000;

function makeClock(now = new Date()) {
  const istNow = new Date(now.getTime() + IST_OFFSET_MS);
  const y = istNow.getUTCFullYear();
  const m = istNow.getUTCMonth();
  const day = istNow.getUTCDate();
  /** d days ago (negative = future) at hour h (decimal) IST. */
  const at = (d: number, h: number) => {
    const hh = Math.floor(h);
    const mm = Math.round((h - hh) * 60);
    return new Date(Date.UTC(y, m, day - d, hh, mm) - IST_OFFSET_MS);
  };
  /** A moment that must already have happened. Keeps same-day order. */
  const past = (d: number, h: number) => {
    const t = at(d, h);
    if (t.getTime() < now.getTime()) return t;
    return new Date(now.getTime() - (24 - h) * 10 * 60 * 1000);
  };
  /** A moment that must still be ahead (booked visits). */
  const future = (d: number, h: number) => {
    const t = at(d, h);
    return t.getTime() > now.getTime() ? t : new Date(t.getTime() + 24 * 3600 * 1000);
  };
  return { now, at, past, future };
}

function token(prefix: string) {
  return `${prefix}-${randomBytes(6).toString("hex")}`;
}

function leadPhone(i: number) {
  return `9100000720${String(i + 1).padStart(2, "0")}`;
}

/** Small deterministic PRNG so website traffic looks the same on every run. */
function prng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

export async function getWalkthroughAccount() {
  return sqlOne<{ id: string; owner_email: string | null; is_demo: boolean }>(
    `select id, owner_email, is_demo from accounts where slug=$1`,
    [WT_SLUG],
  );
}

export async function ensureWalkthroughTenant(opts?: { reset?: boolean; password?: string; now?: Date }) {
  const existing = await getWalkthroughAccount();
  if (existing) {
    if ((existing.owner_email || "").toLowerCase() !== WT_OWNER_EMAIL) {
      return { ok: false as const, error: "slug_taken_by_another_account" };
    }
    if (!opts?.reset) return { ok: true as const, created: false, accountId: existing.id };
    await sql(`delete from accounts where id=$1 and slug=$2 and lower(owner_email)=$3`, [
      existing.id,
      WT_SLUG,
      WT_OWNER_EMAIL,
    ]);
  }
  // Team logins are unique across tenants: refuse if one belongs elsewhere.
  const clash = await sqlOne<{ email: string }>(
    `select email from portal_users where lower(email) = any($1::text[]) limit 1`,
    [WT_TEAM.map((t) => t.email.toLowerCase())],
  );
  if (clash) return { ok: false as const, error: `login_email_in_use:${clash.email}` };

  const clock = makeClock(opts?.now);
  const password = opts?.password || WT_LOCAL_PASSWORD;
  const accountId = await createAccount(clock);
  const users = await createTeam(accountId, password, clock);
  const brands = await createBrands(accountId, clock);
  const projects = await createProjects(accountId, brands, clock);
  const listings = await createListings(accountId, brands, projects, clock);
  const leads = await createLeads(accountId, users, listings, clock);
  await createConversations(accountId, users, listings, leads, brands, clock);
  await createExtras(accountId, listings, clock);
  return { ok: true as const, created: true, accountId, counts: await walkthroughCounts(accountId) };
}

type Clock = ReturnType<typeof makeClock>;
type ListingRow = { id: string; code: string; price: number; title: string; brandId: string; projectId: string | null; locality: string; type: string };

async function createAccount(clock: Clock) {
  const owner = WT_TEAM[0];
  const account = await sqlOne<{ id: string }>(
    `insert into accounts (slug, product_name, status, owner_email, billing_email, is_demo, subscription_plan, subscription_status, state, created_at)
     values ($1,'Sambhaal Property','active',$2,$2,false,'business','active',$3,$4)
     returning id`,
    [WT_SLUG, owner.email, WT_STATE, clock.past(150, 11)],
  );
  if (!account) throw new Error("walkthrough_account_create_failed");
  const id = account.id;
  const address = "SCO 41, Sector 65, Golf Course Extension Road, Gurugram, Haryana 122102";

  await sql(
    `insert into dealer_profiles
     (account_id, business_name, owner_name, mobile, whatsapp_number, email, business_address, city, state,
      description, onboarding_step, onboarding_completed, maps_url, logo_url, created_at)
     values ($1,$2,$3,$4,$4,$5,$6,$7,$8,$9,6,true,$10,null,$11)`,
    [
      id,
      WT_BUSINESS,
      owner.name,
      WT_OFFICE_PHONE,
      "hello@aravalicrest.in",
      address,
      WT_CITY,
      WT_STATE,
      "Gurugram property consultants since 2014. Resale homes, new launches, rentals and office space across Golf Course Extension Road, Sohna Road, DLF and Dwarka Expressway.",
      `https://maps.google.com/?q=${encodeURIComponent("Sector 65, Golf Course Extension Road, Gurugram")}`,
      clock.past(150, 11),
    ],
  );

  await sql(
    `insert into account_config
     (account_id, business_type, property_segments, listing_intents, cities_served, localities_served,
      business_hours, languages, categories, timezone)
     values ($1,'agency','{residential,commercial}','{buy,sell,rent,lease}',$2,$3,$4::jsonb,'{Hindi,English,Punjabi}',
      '{Apartments,"Builder floors",Plots,Offices,Shops}','Asia/Kolkata')`,
    [
      id,
      [WT_CITY],
      [
        "Golf Course Extension Road",
        "Sohna Road",
        "DLF Phase 4",
        "DLF Phase 5",
        "Dwarka Expressway",
        "New Gurugram",
        "Sector 44",
        "Sector 46",
      ],
      JSON.stringify({ mon_fri: "10:00-19:30", sat: "10:00-19:00", sun: "11:00-17:00" }),
    ],
  );

  // WhatsApp stays disconnected: nothing can be sent from this account.
  await sql(
    `insert into account_wa (account_id, display_number, connection_status, welcome_message)
     values ($1,$2,'disconnected',$3)`,
    [id, WT_OFFICE_PHONE, "Namaste! Thanks for contacting Aravali Crest Realty. Tell us your budget, BHK and preferred area."],
  );

  await sql(`insert into usage_caps (account_id) values ($1) on conflict do nothing`, [id]);
  await sql(`insert into notification_preferences (account_id) values ($1) on conflict do nothing`, [id]);
  for (const rule of DEFAULT_SCORING_RULES) {
    await sql(
      `insert into lead_scoring_rules (account_id, rule_key, label, points, enabled) values ($1,$2,$3,$4,true)`,
      [id, rule.rule_key, rule.label, rule.points],
    );
  }
  for (let weekday = 1; weekday <= 6; weekday++) {
    await sql(
      `insert into appointment_slots (account_id, weekday, start_time, end_time)
       values ($1,$2,'10:30','13:30'), ($1,$2,'15:00','19:00')`,
      [id, weekday],
    );
  }
  await sql(
    `insert into appointment_slots (account_id, weekday, start_time, end_time) values ($1,0,'11:00','17:00')`,
    [id],
  );

  const { ensureSubscriptionPlans, getPlanByCode } = await import("@/lib/billing/plans");
  await ensureSubscriptionPlans();
  const plan = await getPlanByCode("business");
  if (plan) {
    await sql(
      `insert into subscriptions (account_id, plan_id, status, billing_cycle, current_period_start, current_period_end, demo)
       values ($1,$2,'active','yearly',$3,$4,false)`,
      [id, plan.id, clock.at(150, 11), clock.at(-215, 11)],
    );
  }

  await sql(
    `insert into microsite_settings
     (account_id, template_id, primary_color, accent_color, banner_images, contact_phone, contact_email, contact_whatsapp,
      website_path, sections, hero_title, hero_subtitle, about_text, why_choose_us, testimonials, seo_title, seo_description, published)
     values ($1,'professional',$2,$3,$4,$5,$6,$5,$7,$8::jsonb,$9,$10,$11,$12,'[]'::jsonb,$13,$14,true)`,
    [
      id,
      WT_BRANDS[0].primary,
      WT_BRANDS[0].accent,
      [WT_IMG.tower1, WT_IMG.living, WT_IMG.luxury1],
      WT_OFFICE_PHONE,
      "hello@aravalicrest.in",
      WT_SLUG,
      JSON.stringify({
        hero: true,
        search: true,
        featured: true,
        latest: true,
        localities: true,
        categories: true,
        about: true,
        why: true,
        testimonials: false,
        contact: true,
        maps: true,
      }),
      WT_BRANDS[0].heroTitle,
      WT_BRANDS[0].heroSubtitle,
      "Aravali Crest Realty is a Gurugram property consultancy founded in 2014 by Ankit Bhardwaj. Our team of five works across Golf Course Extension Road, Sohna Road, DLF, Dwarka Expressway and New Gurugram, helping families and businesses buy, rent and lease with clear paperwork and honest advice.",
      [
        "Local team covering every major Gurugram corridor",
        "Every property visited and documents checked before listing",
        "Site visits on weekdays and Sundays",
        "Clear quotations with stamp duty and charges upfront",
      ],
      "Aravali Crest Realty | Homes, rentals and offices in Gurugram",
      "Resale apartments, builder floors, new launches, rentals and office space across Gurugram.",
    ],
  );
  return id;
}

async function createTeam(accountId: string, password: string, clock: Clock) {
  const hash = hashPassword(password);
  const users = {} as Record<AgentKey, string>;
  for (const [i, t] of WT_TEAM.entries()) {
    const row = await sqlOne<{ id: string }>(
      `insert into portal_users
       (email, name, password_hash, role, account_id, active, agent_availability, routing_weight, is_routing_agent, created_at)
       values ($1,$2,$3,'dealer_admin',$4,true,$5,$6,$7,$8)
       returning id`,
      [t.email, t.name, hash, accountId, t.availability, t.weight, t.key !== "ankit", clock.past(150 - i * 20, 11)],
    );
    users[t.key] = row!.id;
  }
  return users;
}

async function createBrands(accountId: string, clock: Clock) {
  const ids = {} as Record<string, string>;
  for (const b of WT_BRANDS) {
    const row = await sqlOne<{ id: string }>(
      `insert into brands
       (account_id, name, slug, primary_color, accent_color, contact_phone, contact_email, contact_whatsapp,
        description, seo_title, seo_description, is_default, active, created_at)
       values ($1,$2,$3,$4,$5,$6,$7,$6,$8,$9,$10,$11,true,$12)
       returning id`,
      [
        accountId,
        b.name,
        b.slug,
        b.primary,
        b.accent,
        WT_OFFICE_PHONE,
        b.key === "main" ? "hello@aravalicrest.in" : "newhomes@aravalicrest.in",
        b.description,
        `${b.name} | Gurugram`,
        b.description,
        b.isDefault,
        clock.past(b.isDefault ? 150 : 90, 12),
      ],
    );
    ids[b.key] = row!.id;
    await sql(
      `insert into brand_microsite_settings
       (brand_id, account_id, template_id, primary_color, accent_color, banner_images, contact_phone, contact_email,
        contact_whatsapp, website_path, sections, hero_title, hero_subtitle, about_text, why_choose_us, testimonials,
        seo_title, seo_description, published)
       values ($1,$2,'professional',$3,$4,$5,$6,$7,$6,$8,$9::jsonb,$10,$11,$12,$13,'[]'::jsonb,$14,$15,true)`,
      [
        row!.id,
        accountId,
        b.primary,
        b.accent,
        b.key === "main" ? [WT_IMG.tower1, WT_IMG.living] : [WT_IMG.tower1, WT_IMG.apt1],
        WT_OFFICE_PHONE,
        b.key === "main" ? "hello@aravalicrest.in" : "newhomes@aravalicrest.in",
        b.key === "main" ? WT_SLUG : `${WT_SLUG}-${b.slug}`,
        JSON.stringify({ hero: true, featured: true, about: true, why: true, testimonials: false, contact: true }),
        b.heroTitle,
        b.heroSubtitle,
        b.description,
        ["Verified documents", "Visits on weekdays and Sundays", "Clear price sheets"],
        `${b.name} | Gurugram`,
        b.description,
      ],
    );
  }
  return ids;
}

async function createProjects(accountId: string, brands: Record<string, string>, clock: Clock) {
  const ids = {} as Record<string, string>;
  for (const p of WT_PROJECTS) {
    const row = await sqlOne<{ id: string }>(
      `insert into projects
       (account_id, brand_id, name, slug, project_type, status, city, locality, state, pincode, address,
        price_min, price_max, amenities, gallery, description, location_highlights, seo_title, seo_description,
        published, created_at)
       values ($1,$2,$3,$4,$5,'active',$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,true,$19)
       returning id`,
      [
        accountId,
        brands[p.brand],
        p.name,
        p.slug,
        p.type,
        WT_CITY,
        p.locality,
        WT_STATE,
        p.pincode,
        p.address,
        p.priceMin,
        p.priceMax,
        p.amenities,
        p.gallery,
        p.description,
        p.highlights,
        `${p.name}, ${p.locality} | Aravali Crest`,
        p.description,
        clock.past(80, 12),
      ],
    );
    ids[p.key] = row!.id;
  }
  return ids;
}

async function createListings(
  accountId: string,
  brands: Record<string, string>,
  projects: Record<string, string>,
  clock: Clock,
) {
  const rows: Record<string, ListingRow> = {};
  for (const l of WT_LISTINGS) {
    const created = clock.past(l.d, 12);
    const row = await sqlOne<{ id: string }>(
      `insert into listings
       (account_id, property_code, title, property_type, listing_type, category, city, locality, address, price, negotiable,
        bhk, bathrooms, area, area_unit, carpet_area, builtup_area, furnishing, floor_no, total_floors, amenities, description,
        images, availability, featured, source, active, brand_id, project_id, state, pincode, created_at, updated_at)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,true,$11,$12,$13,'sqft',$14,$13,$15,$16,$17,$18,$19,$20,$21,$22,'manual',true,
        $23,$24,$25,$26,$27,$27)
       returning id`,
      [
        accountId,
        l.code,
        l.title,
        l.type,
        l.listingType,
        l.category,
        WT_CITY,
        l.locality,
        l.address,
        l.price,
        l.bhk,
        l.baths,
        l.area,
        l.carpet,
        l.furnishing,
        l.floor,
        l.totalFloors,
        l.amenities,
        l.description,
        l.images,
        l.availability,
        l.featured,
        brands[l.brand],
        l.project ? projects[l.project] : null,
        WT_STATE,
        l.pincode,
        created,
      ],
    );
    rows[l.code] = {
      id: row!.id,
      code: l.code,
      price: l.price,
      title: l.title,
      brandId: brands[l.brand],
      projectId: l.project ? projects[l.project] : null,
      locality: l.locality,
      type: l.type,
    };
  }
  return rows;
}

type LeadRow = { id: string; name: string; phone: string; listing: string };

async function createLeads(
  accountId: string,
  users: Record<AgentKey, string>,
  listings: Record<string, ListingRow>,
  clock: Clock,
) {
  const out: Record<string, LeadRow> = {};
  const agentName = (k: AgentKey) => WT_TEAM.find((t) => t.key === k)!.name;

  for (const [i, ld] of WT_LEADS.entries()) {
    const listing = listings[ld.listing];
    const phone = leadPhone(i);
    const created = clock.past(ld.d, ld.h);
    const acts = [
      [ld.d, ld.h, "created", `Enquiry received from ${sourceLabel(ld.source)}`] as const,
      ...ld.activities,
    ];
    const lastAct = acts.reduce((a, b) => (clock.past(b[0], b[1]) > clock.past(a[0], a[1]) ? b : a));
    const updated = clock.past(lastAct[0], lastAct[1]);
    const followUp = ld.followUp ? clock.at(ld.followUp[0], ld.followUp[1]) : null;

    const row = await sqlOne<{ id: string }>(
      `insert into leads
       (account_id, name, mobile, whatsapp_number, email, interested_type, preferred_location, budget_min, budget_max,
        intent, message, listing_id, source, source_detail, external_lead_id, status, priority, follow_up_at,
        consent, whatsapp_consent, phone_consent, assigned_to_user_id, brand_id, project_id, created_at, updated_at)
       values ($1,$2,$3,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,true,true,true,$18,$19,$20,$21,$22)
       returning id`,
      [
        accountId,
        ld.name,
        phone,
        ld.email ?? null,
        listing.type,
        listing.locality,
        ld.budget[0],
        ld.budget[1],
        ld.intent,
        ld.message,
        listing.id,
        ld.source,
        ld.sourceDetail ?? null,
        ld.externalId ?? null,
        ld.status,
        ld.priority,
        followUp,
        users[ld.agent],
        listing.brandId,
        listing.projectId,
        created,
        updated,
      ],
    );
    const leadId = row!.id;
    out[ld.name] = { id: leadId, name: ld.name, phone, listing: ld.listing };

    for (const [d, h, type, body, by] of acts) {
      await sql(
        `insert into lead_activities (account_id, lead_id, activity_type, body, meta, created_at)
         values ($1,$2,$3,$4,$5::jsonb,$6)`,
        [
          accountId,
          leadId,
          type,
          body,
          JSON.stringify(by ? { by: agentName(by), user_id: users[by] } : {}),
          clock.past(d, h),
        ],
      );
    }

    for (const v of ld.visits ?? []) {
      const vListing = listings[v.listing ?? ld.listing];
      const when = v.status === "scheduled" ? clock.future(v.d, v.h) : clock.past(v.d, v.h);
      const booked = new Date(Math.max(created.getTime(), when.getTime() - 3 * 24 * 3600 * 1000));
      const bookedAt = booked.getTime() > clock.now.getTime() ? clock.now : booked;
      await sql(
        `insert into visits
         (account_id, listing_id, lead_id, customer_name, customer_phone, scheduled_at, duration_minutes, status,
          outcome, notes, visitors_count, feedback, assigned_agent_id, created_at, updated_at)
         values ($1,$2,$3,$4,$5,$6,45,$7,$8,$9,$10,$11,$12,$13,$14)`,
        [
          accountId,
          vListing.id,
          leadId,
          ld.name,
          phone,
          when,
          v.status,
          v.outcome ?? null,
          v.notes,
          v.people,
          v.feedback ?? null,
          users[ld.agent],
          bookedAt,
          v.status === "scheduled" ? bookedAt : when,
        ],
      );
    }

    if (ld.callback) {
      const cb = ld.callback;
      await sql(
        `insert into callback_requests (account_id, lead_id, customer_name, phone, preferred_at, query, status, notes, created_at, updated_at)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$9)`,
        [
          accountId,
          leadId,
          ld.name,
          phone,
          clock.at(cb.d, cb.h),
          cb.query,
          cb.status,
          cb.notes ?? null,
          new Date(Math.min(clock.now.getTime(), Math.max(created.getTime(), clock.at(cb.d, cb.h).getTime() - 6 * 3600 * 1000))),
        ],
      );
    }

    if (ld.quote) {
      await createQuotation(accountId, leadId, ld.name, phone, listing, ld.quote, clock);
    }
  }
  return out;
}

async function createQuotation(
  accountId: string,
  leadId: string,
  name: string,
  phone: string,
  listing: ListingRow,
  q: NonNullable<(typeof WT_LEADS)[number]["quote"]>,
  clock: Clock,
) {
  const neg = q.negotiated;
  const brokerage = Math.round((neg * q.brokeragePct) / 100);
  const gst = Math.round(brokerage * 0.18);
  const stamp = Math.round((neg * q.stampDutyPct) / 100);
  const registration = 50000;
  const legal = 25000;
  const parking = q.parking ?? 0;
  const maintenance = q.maintenance ?? 0;
  const total = neg + brokerage + gst + stamp + registration + legal + parking + maintenance;
  const created = clock.past(q.d, 14);
  const validity = new Date(created.getTime() + 15 * 24 * 3600 * 1000).toISOString().slice(0, 10);
  const viewed = q.status === "viewed" || q.status === "accepted" || q.status === "revised" ? clock.past(q.d - 1 < 0 ? 0 : q.d - 1, 20) : null;

  const row = await sqlOne<{ id: string }>(
    `insert into quotations
     (account_id, lead_id, listing_id, template_id, quotation_number, property_price, booking_amount, token_amount,
      negotiated_price, brokerage, registration_charges, stamp_duty, parking_charges, legal_charges, maintenance,
      additional_charges, discount, taxes, total, payment_terms, validity_date, special_instructions, terms, status,
      view_token, viewed_at, recipient_name, recipient_whatsapp, possession_timeline, dealer_notes,
      include_visit_invite, created_at, updated_at)
     values ($1,$2,$3,'professional',$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,0,$15,$16,$17,$18,$19,$20,$21,$22,
      $23,$24,$25,$26,$27,$28,false,$29,$29)
     returning id`,
    [
      accountId,
      leadId,
      listing.id,
      q.number,
      listing.price,
      Math.round(neg * 0.1),
      q.token,
      neg,
      brokerage,
      registration,
      stamp,
      parking,
      legal,
      maintenance,
      0,
      gst,
      total,
      listing.type === "Office" || listing.projectId && q.parking
        ? "10% at booking (including token), balance as per the payment plan."
        : "Token on acceptance, 10% at agreement to sell, balance at registry.",
      validity,
      q.notes,
      "Stamp duty and registration are as per current Haryana rates and are paid at the sub-registrar office. GST applies to brokerage. Prices are subject to the final agreement.",
      q.status,
      token("qt"),
      viewed,
      name,
      phone,
      q.possession,
      q.notes,
      created,
    ],
  );
  const items: Array<[string, number]> = [
    ["Negotiated property price", neg],
    ["Brokerage", brokerage],
    ["GST on brokerage (18%)", gst],
    [`Stamp duty (${q.stampDutyPct}%)`, stamp],
    ["Registration fee", registration],
    ["Legal and documentation", legal],
    ["Car parking", parking],
    ["Maintenance deposit (IFMS)", maintenance],
  ];
  for (const [label, amount] of items) {
    if (!amount) continue;
    await sql(`insert into quotation_items (quotation_id, label, amount) values ($1,$2,$3)`, [row!.id, label, amount]);
  }
}

async function createConversations(
  accountId: string,
  users: Record<AgentKey, string>,
  listings: Record<string, ListingRow>,
  leads: Record<string, LeadRow>,
  brands: Record<string, string>,
  clock: Clock,
) {
  for (const c of WT_CONVERSATIONS) {
    const lead = leads[c.lead];
    if (!lead) continue;
    const listing = listings[lead.listing];
    const times = c.msgs.map((m) => clock.past(m[0], m[1]));
    const last = times[times.length - 1];
    const human = c.status === "human";
    const conv = await sqlOne<{ id: string }>(
      `insert into conversations
       (account_id, wa_id, customer_name, status, unread_count, property_context_id, last_message_at, created_at,
        assigned_to_user_id, lead_id, labels, follow_up_required, inbox_status, control_mode, takeover_at, brand_id)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
       returning id`,
      [
        accountId,
        lead.phone,
        lead.name,
        c.status,
        c.unread,
        listing.id,
        last,
        times[0],
        users[c.agent],
        lead.id,
        c.labels,
        c.followUp,
        c.inbox,
        human ? "HUMAN_TAKEOVER" : "BOT_ACTIVE",
        human ? times[0] : null,
        listing.brandId ?? brands.main,
      ],
    );
    for (const [i, m] of c.msgs.entries()) {
      const [, , dir, body, auto] = m;
      const isLastOutbound = dir === "outbound" && !c.msgs.slice(i + 1).some((x) => x[2] === "inbound");
      await sql(
        `insert into conversation_messages
         (conversation_id, account_id, direction, body, is_automated, created_at, delivery_status, created_by_user_id)
         values ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [
          conv!.id,
          accountId,
          dir,
          body,
          Boolean(auto),
          times[i],
          dir === "inbound" ? "delivered" : isLastOutbound ? "delivered" : "read",
          dir === "outbound" && !auto ? users[c.agent] : null,
        ],
      );
    }
  }
}

async function createExtras(
  accountId: string,
  listings: Record<string, ListingRow>,
  clock: Clock,
) {
  for (const [title, body] of WT_QUICK_REPLIES) {
    await sql(`insert into quick_replies (account_id, title, body) values ($1,$2,$3)`, [accountId, title, body]);
  }

  // Automations: installed, but anything that would message a customer stays off.
  const { ensureStandardAutomationRules } = await import("@/lib/automation-install");
  await ensureStandardAutomationRules(accountId);
  await sql(`update automation_rules set enabled=false where account_id=$1 and channel <> 'internal'`, [accountId]);

  // QR codes: microsite, visiting card and four site boards.
  const site = `/site/${WT_SLUG}`;
  await sql(
    `insert into property_qr_codes (account_id, listing_id, kind, target_url, scan_count, enquiry_count, created_at)
     values ($1,null,'microsite',$2,64,0,$3), ($1,null,'visiting_card',$2,38,0,$3)`,
    [accountId, site, clock.past(120, 12)],
  );
  const boards: Array<[string, number, number]> = [
    ["ACR-402", 27, 1],
    ["ACR-104", 19, 0],
    ["ACR-205", 22, 0],
    ["ACR-101", 15, 0],
  ];
  for (const [code, scans, enq] of boards) {
    const l = listings[code];
    await sql(
      `insert into property_qr_codes (account_id, listing_id, kind, target_url, scan_count, enquiry_count, created_at)
       values ($1,$2,'property',$3,$4,$5,$6)`,
      [accountId, l.id, `${site}/property/${l.id}`, scans, enq, clock.past(40, 12)],
    );
  }

  for (const [code, downloads] of [["ACR-201", 11], ["ACR-205", 7], ["ACR-102", 4]] as const) {
    await sql(
      `insert into brochures (account_id, listing_id, public_token, download_count, generated_at)
       values ($1,$2,$3,$4,$5)`,
      [accountId, listings[code].id, token("bro"), downloads, clock.past(20, 12)],
    );
  }

  await sql(
    `insert into property_comparisons (account_id, share_token, listing_ids, created_at) values ($1,$2,$3,$4)`,
    [accountId, token("cmp"), ["ACR-201", "ACR-202", "ACR-203"].map((c) => listings[c].id), clock.past(13, 11)],
  );

  // Microsite traffic for the last 30 days (modest, weekend-heavy).
  const rand = prng(41);
  const codes = Object.keys(listings);
  const events: Array<[string, string, string | null, string, Date]> = [];
  for (let d = 29; d >= 0; d--) {
    const weekday = new Date(clock.at(d, 12).getTime() + IST_OFFSET_MS).getUTCDay();
    const views = 4 + Math.floor(rand() * 6) + (weekday === 0 || weekday === 6 ? 4 : 0);
    for (let v = 0; v < views; v++) {
      const onListing = rand() < 0.6;
      const l = onListing ? listings[codes[Math.floor(rand() * codes.length)]] : null;
      const src = ["organic", "organic", "whatsapp", "facebook", "instagram", "direct"][Math.floor(rand() * 6)];
      events.push(["page_view", l ? `${site}/property/${l.id}` : site, l?.id ?? null, src, clock.past(d, 9 + rand() * 12)]);
      if (l && rand() < 0.12) {
        events.push(["cta_whatsapp", `${site}/property/${l.id}`, l.id, src, clock.past(d, 9 + rand() * 12)]);
      }
      if (l && rand() < 0.05) {
        events.push(["cta_callback", `${site}/property/${l.id}`, l.id, src, clock.past(d, 9 + rand() * 12)]);
      }
    }
  }
  for (const ld of WT_LEADS) {
    if (ld.source !== "website" || ld.d > 29) continue;
    const l = listings[ld.listing];
    events.push(["form_submit", `${site}/property/${l.id}`, l.id, "organic", clock.past(ld.d, ld.h)]);
  }
  const qrLead = WT_LEADS.find((l) => l.source === "qr");
  if (qrLead) {
    const l = listings[qrLead.listing];
    events.push(["qr_scan", `${site}/property/${l.id}`, l.id, "qr", clock.past(qrLead.d, qrLead.h - 0.1)]);
  }
  for (const [type, path, listingId, source, at] of events) {
    await sql(
      `insert into website_events (account_id, event_type, path, listing_id, source, created_at) values ($1,$2,$3,$4,$5,$6)`,
      [accountId, type, path, listingId, source, at],
    );
  }

  // Message templates and one draft campaign (draft only: never scheduled or sent).
  const tpl = await sqlOne<{ id: string }>(
    `insert into campaign_message_templates (account_id, channel, name, body, description)
     values ($1,'whatsapp','New Gurugram 3BHK shortlist',
       'Hi {{name}}, this is {{business}}. We have ready 3BHK homes in Sector 89 within your budget. Reply YES to get the shortlist and visit slots.',
       'For buyers looking at New Gurugram')
     returning id`,
    [accountId],
  );
  await sql(
    `insert into campaign_message_templates (account_id, channel, name, body, description)
     values ($1,'whatsapp','Sunday visit invite',
       'Hi {{name}}, we are arranging site visits this Sunday between 11 am and 5 pm. Reply with a time that suits you.',
       'Weekend visit invite')`,
    [accountId],
  );
  await sql(
    `insert into marketing_campaigns
     (account_id, name, source, medium, campaign_key, listing_id, landing_path, spend_inr, channel, template_id, status,
      message_body, audience_source, audience_count, skip_no_consent, created_at)
     values ($1,'Sundaram Greens shortlist','whatsapp','message','sundaram-shortlist',$2,$3,0,'whatsapp',$4,'draft',
      'Hi {{name}}, this is {{business}}. We have ready 3BHK homes in Sector 89 within your budget. Reply YES to get the shortlist and visit slots.',
      'system_leads',0,true,$5)`,
    [accountId, listings["ACR-205"].id, site, tpl!.id, clock.past(2, 16)],
  );

}

export async function walkthroughCounts(accountId: string) {
  return sqlOne<Record<string, number>>(
    `select
       (select count(*)::int from portal_users where account_id=$1) as team,
       (select count(*)::int from brands where account_id=$1) as brands,
       (select count(*)::int from projects where account_id=$1) as projects,
       (select count(*)::int from listings where account_id=$1) as listings,
       (select count(*)::int from leads where account_id=$1) as leads,
       (select count(*)::int from lead_activities where account_id=$1) as activities,
       (select count(*)::int from visits where account_id=$1) as visits,
       (select count(*)::int from callback_requests where account_id=$1) as callbacks,
       (select count(*)::int from quotations where account_id=$1) as quotations,
       (select count(*)::int from conversations where account_id=$1) as conversations,
       (select count(*)::int from website_events where account_id=$1) as website_events`,
    [accountId],
  );
}
