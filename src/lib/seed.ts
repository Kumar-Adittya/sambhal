import { sql, sqlOne } from "./db";
import { hashPassword } from "./password";
import { DEFAULT_SCORING_RULES } from "./scoring";

const IMG = {
  luxury1: "https://images.unsplash.com/photo-1613490493576-7fde63acd811?w=1200&q=80",
  luxury2: "https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?w=1200&q=80",
  luxury3: "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?w=1200&q=80",
  apt1: "https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?w=1200&q=80",
  apt2: "https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?w=1200&q=80",
  apt3: "https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?w=1200&q=80",
  office1: "https://images.unsplash.com/photo-1497366216548-37526070297c?w=1200&q=80",
  office2: "https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?w=1200&q=80",
  villa1: "https://images.unsplash.com/photo-1564013799919-ab600027ffc6?w=1200&q=80",
  villa2: "https://images.unsplash.com/photo-1600047509807-ba8b95cdc5e4?w=1200&q=80",
};

/**
 * Demo phone numbers are fictional on purpose: +91 followed by a national
 * number that starts with 0. Indian mobiles start with 6-9 and no Indian
 * subscriber number starts with 0 (the trunk prefix), so these can never
 * reach a real person on a call or on WhatsApp. See isFictionalPhone().
 */
function demoLeadPhone(dealerIndex: number, leadIndex: number) {
  return `91000002${String(dealerIndex * 100 + leadIndex).padStart(4, "0")}`;
}

type DealerSeed = {
  slug: string;
  business: string;
  owner: string;
  city: string;
  template: "luxury" | "marketplace" | "professional";
  primary: string;
  accent: string;
  phone: string;
  email: string;
  description: string;
  heroTitle: string;
  heroSubtitle: string;
};

const DEALERS: DealerSeed[] = [
  {
    slug: "aura-estates",
    business: "Aura Estates",
    owner: "Meera Kapoor",
    city: "Mumbai",
    template: "luxury",
    primary: "#1A1A1A",
    accent: "#B8956C",
    phone: "910000010001",
    email: "meera@auraestates.in",
    description: "Curated luxury homes across South Mumbai and Bandra.",
    heroTitle: "Homes that feel like quiet luxury",
    heroSubtitle: "Sea-facing apartments, private villas, and signature residences — personally vetted.",
  },
  {
    slug: "nestfind",
    business: "NestFind Realty",
    owner: "Arjun Patel",
    city: "Pune",
    template: "marketplace",
    primary: "#0B3D91",
    accent: "#F5A623",
    phone: "910000010002",
    email: "arjun@nestfind.in",
    description: "Search-first marketplace for buyers and renters across Pune.",
    heroTitle: "Find the right home faster",
    heroSubtitle: "Filter by budget, locality, and BHK — then book a visit in one tap.",
  },
  {
    slug: "sharma-properties",
    business: "Sharma Properties",
    owner: "Rakesh Sharma",
    city: "Delhi",
    template: "professional",
    primary: "#0F3D2E",
    accent: "#C45C26",
    phone: "910000010003",
    email: "rakesh@sharmaproperties.in",
    description: "Trusted local dealer for residential and commercial deals in NCR.",
    heroTitle: "Your neighbourhood property expert",
    heroSubtitle: "Honest advice, clear pricing, and end-to-end deal support.",
  },
];

export async function seedDemoData() {
  const { isDemoBootstrapAllowed } = await import("@/lib/security/demo-bootstrap");
  if (!isDemoBootstrapAllowed()) {
    throw new Error("demo_seed_blocked_on_production_like_host");
  }
  for (const d of DEALERS) {
    const [account] = await sql<{ id: string }>(
      `insert into accounts (slug, product_name, status, owner_email, is_demo, subscription_plan)
       values ($1, 'Sambhal Property', 'active', $2, true, 'growth')
       returning id`,
      [d.slug, d.email],
    );
    if (!account?.id) throw new Error(`failed to create account ${d.slug}`);
    const accountId = account.id;

    await sql(
      `insert into dealer_profiles
       (account_id, business_name, owner_name, mobile, whatsapp_number, email, business_address, city, description, onboarding_step, onboarding_completed, maps_url)
       values ($1,$2,$3,$4,$4,$5,$6,$7,$8,6,true,$9)`,
      [
        accountId,
        d.business,
        d.owner,
        d.phone,
        d.email,
        `${d.business}, ${d.city}`,
        d.city,
        d.description,
        `https://maps.google.com/?q=${encodeURIComponent(d.city)}`,
      ],
    );

    await sql(
      `insert into account_config
       (account_id, business_type, property_segments, listing_intents, cities_served, localities_served, business_hours, languages, categories)
       values ($1,'agency','{residential,commercial}','{buy,sell,rent}',$2,$3,
       '{"mon_fri":"10:00-19:00","sat":"10:00-17:00"}'::jsonb,'{English,Hindi}','{Apartments,Villas,Offices}')`,
      [accountId, [d.city], d.city === "Mumbai" ? ["Bandra","Worli","Juhu"] : d.city === "Pune" ? ["Baner","Kharadi","Koregaon Park"] : ["Dwarka","Saket","Gurugram"]],
    );

    await sql(
      `insert into account_wa
       (account_id, waba_id, phone_number_id, display_number, connection_status, welcome_message)
       values ($1,'demo-waba','demo-phone',$2,'connected',$3)`,
      [accountId, d.phone, `Welcome to ${d.business}. Tell us your budget and preferred locality.`],
    );

    await sql(
      `insert into wa_credentials (account_id, access_token_encrypted, token_hint)
       values ($1, $2, '****DEMO')`,
      [accountId, "vault:demo-token-not-for-production"],
    );

    await sql(
      `insert into usage_caps (account_id, max_jobs, max_messages_per_day, estimated_automation_cost_inr, messages_today)
       values ($1, 4, 800, 4200, 37)`,
      [accountId],
    );

    await sql(
      `insert into microsite_settings
       (account_id, template_id, primary_color, accent_color, banner_images, contact_phone, contact_email, contact_whatsapp,
        website_path, sections, hero_title, hero_subtitle, about_text, why_choose_us, testimonials, seo_title, seo_description, published)
       values ($1,$2,$3,$4,$5,$6,$7,$6,$8,$9::jsonb,$10,$11,$12,$13,$14::jsonb,$15,$16,true)`,
      [
        accountId,
        d.template,
        d.primary,
        d.accent,
        [IMG.luxury1, IMG.apt1, IMG.villa1],
        d.phone,
        d.email,
        d.slug,
        JSON.stringify({
          hero: true,
          search: true,
          featured: true,
          latest: true,
          localities: true,
          categories: true,
          about: true,
          why: true,
          testimonials: true,
          contact: true,
          maps: true,
        }),
        d.heroTitle,
        d.heroSubtitle,
        d.description,
        ["Verified listings only", "WhatsApp-first responses", "Site visits scheduled same day", "Transparent quotations"],
        JSON.stringify([
          { name: "Ananya R.", text: "Got three matching flats within an hour on WhatsApp.", city: d.city },
          { name: "Vikram S.", text: "Site visit and quotation were handled smoothly.", city: d.city },
        ]),
        `${d.business} | Properties in ${d.city}`,
        `Browse verified properties from ${d.business} in ${d.city}.`,
      ],
    );

    await sql(
      `insert into notification_preferences (account_id) values ($1)`,
      [accountId],
    );

    for (const rule of DEFAULT_SCORING_RULES) {
      await sql(
        `insert into lead_scoring_rules (account_id, rule_key, label, points, enabled)
         values ($1,$2,$3,$4,true)`,
        [accountId, rule.rule_key, rule.label, rule.points],
      );
    }

    for (let weekday = 1; weekday <= 6; weekday++) {
      await sql(
        `insert into appointment_slots (account_id, weekday, start_time, end_time)
         values ($1,$2,'10:00','13:00'), ($1,$2,'15:00','19:00')`,
        [accountId, weekday],
      );
    }

    const listings = listingsFor(d);
    const listingIds: string[] = [];
    for (const l of listings) {
      const [row] = await sql<{ id: string }>(
        `insert into listings
         (account_id, property_code, title, property_type, listing_type, category, city, locality, address, price, negotiable,
          bhk, bathrooms, area, area_unit, carpet_area, builtup_area, furnishing, floor_no, total_floors, amenities, description,
          images, availability, featured, source, active)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,true,$11,$12,$13,'sqft',$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,true)
         returning id`,
        [
          accountId,
          l.code,
          l.title,
          l.type,
          l.listingType,
          l.category,
          d.city,
          l.locality,
          l.address,
          l.price,
          l.bhk,
          l.baths,
          l.area,
          l.carpet,
          l.builtup,
          l.furnishing,
          l.floor,
          l.totalFloors,
          l.amenities,
          l.description,
          l.images,
          l.availability,
          l.featured,
          l.source,
        ],
      );
      listingIds.push(row.id);

      await sql(
        `insert into property_qr_codes (account_id, listing_id, kind, target_url, scan_count, enquiry_count)
         values ($1,$2,'property',$3,$4,$5)`,
        [accountId, row.id, `/site/${d.slug}/property/${row.id}`, Math.floor(Math.random() * 40), Math.floor(Math.random() * 8)],
      );
    }

    await sql(
      `insert into property_qr_codes (account_id, listing_id, kind, target_url, scan_count)
       values ($1,null,'microsite',$2,120), ($1,null,'visiting_card',$2,45)`,
      [accountId, `/site/${d.slug}`],
    );

    const leadDefs = [
      { name: "Neha Gupta", status: "new", score: 72, label: "hot", intent: "buy", budget: 18000000, loc: listings[0].locality, source: "website" },
      { name: "Rohit Malhotra", status: "qualified", score: 55, label: "warm", intent: "buy", budget: 9500000, loc: listings[1].locality, source: "whatsapp" },
      { name: "Sana Iqbal", status: "site_visit_scheduled", score: 68, label: "hot", intent: "rent", budget: 65000, loc: listings[2].locality, source: "instagram" },
      { name: "Karan Mehta", status: "quotation_sent", score: 80, label: "hot", intent: "buy", budget: 22000000, loc: listings[0].locality, source: "qr" },
      { name: "Priya Nair", status: "contacted", score: 22, label: "cold", intent: "buy", budget: 4000000, loc: listings[3]?.locality ?? listings[0].locality, source: "referral" },
      { name: "Amit Joshi", status: "converted", score: 90, label: "hot", intent: "buy", budget: 15000000, loc: listings[1].locality, source: "facebook" },
    ];

    const leadIds: string[] = [];
    for (let i = 0; i < leadDefs.length; i++) {
      const ld = leadDefs[i];
      const [lead] = await sql<{ id: string }>(
        `insert into leads
         (account_id, name, mobile, whatsapp_number, email, interested_type, preferred_location, budget_min, budget_max, intent,
          message, listing_id, source, campaign_id, status, priority, score, score_label, score_explanation, follow_up_at,
          consent, whatsapp_consent, sms_consent, email_consent, created_at)
         values ($1,$2,$3,$3,$4,$5,$6,$7,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17, now() + interval '1 day',
          true, true, true, true, now() - ($18 || ' hours')::interval)
         returning id`,
        [
          accountId,
          ld.name,
          demoLeadPhone(DEALERS.indexOf(d), i),
          `${ld.name.split(" ")[0].toLowerCase()}@example.com`,
          listings[i % listings.length].type,
          ld.loc,
          ld.budget,
          ld.intent,
          "Looking for a suitable property soon.",
          listingIds[i % listingIds.length],
          ld.source,
          null,
          ld.status,
          ld.label === "hot" ? "high" : "medium",
          ld.score,
          ld.label,
          "Budget, intent and engagement signals",
          String(i * 7 + 3),
        ],
      );
      leadIds.push(lead.id);
      await sql(
        `insert into lead_activities (account_id, lead_id, activity_type, body)
         values ($1,$2,'created','Lead captured from ${ld.source}'),
                ($1,$2,'note','Initial qualification pending')`,
        [accountId, lead.id],
      );
    }

    await sql(
      `insert into visits (account_id, listing_id, lead_id, customer_name, customer_phone, scheduled_at, status, outcome, notes, visitors_count)
       values
       ($1,$2,$3,'Sana Iqbal','910000030001', now() + interval '1 day', 'scheduled', null, 'Prefer evening slot', 2),
       ($1,$4,$5,'Amit Joshi','910000030002', now() - interval '3 days', 'completed', 'Interested — negotiation', 'Liked the balcony view', 3)`,
      [accountId, listingIds[2], leadIds[2], listingIds[1], leadIds[5]],
    );

    await sql(
      `insert into callback_requests (account_id, lead_id, customer_name, phone, preferred_at, query, status)
       values ($1,$2,'Priya Nair','910000030003', now() + interval '3 hours', 'Clarify society maintenance', 'pending')`,
      [accountId, leadIds[4]],
    );

    const [quotation] = await sql<{ id: string }>(
      `insert into quotations
       (account_id, lead_id, listing_id, template_id, quotation_number, property_price, negotiated_price, brokerage,
        registration_charges, maintenance, additional_charges, discount, taxes, total, payment_terms, validity_date, status, view_token)
       values ($1,$2,$3,'professional',$4,$5,$6,1.0,1.0,0.5,0.2,0.3,0.18,$7,'30% on booking, balance on possession', current_date + 14, 'sent', $8)
       returning id`,
      [
        accountId,
        leadIds[3],
        listingIds[0],
        `QT-${d.slug.slice(0, 3).toUpperCase()}-1001`,
        listings[0].price,
        listings[0].price * 0.97,
        listings[0].price * 0.97 * 1.05,
        `view-${d.slug}-1001`,
      ],
    );

    await sql(
      `insert into quotation_items (quotation_id, label, amount) values
       ($1,'Negotiated property price',$2),
       ($1,'Estimated charges',$3)`,
      [quotation.id, listings[0].price * 0.97, listings[0].price * 0.97 * 0.05],
    );

    // Inbox demo threads (topped up to 10 via ensureInboxDemoData on /portal/inbox).
    const [conv] = await sql<{ id: string }>(
      `insert into conversations (account_id, wa_id, customer_name, status, unread_count, property_context_id, last_message_at)
       values ($1,'910000030004','Rohit Malhotra','bot',2,$2, now())
       returning id`,
      [accountId, listingIds[1]],
    );

    await sql(
      `insert into conversation_messages (conversation_id, account_id, direction, body, is_automated) values
       ($1,$2,'inbound','Hi, do you have 3BHK near ${listings[1].locality}?', false),
       ($1,$2,'outbound','Yes — I found 2 matching listings within your budget. Shall I share details?', true),
       ($1,$2,'inbound','Please share and book a visit for Saturday.', false)`,
      [conv.id, accountId],
    );

    await sql(
      `insert into quick_replies (account_id, title, body) values
       ($1,'Share brochure','Sharing the property brochure and WhatsApp enquiry link.'),
       ($1,'Offer visit','I can schedule a site visit tomorrow between 4–7 pm. Which slot works?'),
       ($1,'Share quotation','Here is the quotation summary for this property. Reply if you want adjustments.'),
       ($1,'Budget qualify','Thanks for reaching out. What budget and BHK are you looking at, and preferred locality?'),
       ($1,'Payment plan','Typical payment is 30% on booking and balance on possession.'),
       ($1,'Follow-up tomorrow','Shall I follow up tomorrow with 2–3 matching options in your budget?')`,
      [accountId],
    );

    const { ensureInboxDemoData } = await import("./inbox-demo");
    await ensureInboxDemoData(accountId);

    const { ensureStandardAutomationRules, seedDemoAutomationLogs } = await import(
      "./automation-install"
    );
    await ensureStandardAutomationRules(accountId);
    await seedDemoAutomationLogs(accountId);

    await sql(
      `insert into brochures (account_id, listing_id, public_token, download_count)
       values ($1,$2,$3,14)`,
      [accountId, listingIds[0], `bro-${d.slug}-1`],
    );

    await sql(
      `insert into property_comparisons (account_id, share_token, listing_ids)
       values ($1,$2,$3)`,
      [accountId, `cmp-${d.slug}`, listingIds.slice(0, 3)],
    );

    await sql(
      `insert into website_events (account_id, event_type, path, listing_id, source, campaign_key)
       values
       ($1,'page_view','/site/${d.slug}',null,'organic',null),
       ($1,'cta_whatsapp','/site/${d.slug}/property/' || $2::text,$2::uuid,'website',null),
       ($1,'form_submit','/site/${d.slug}',$2::uuid,'facebook','fb_spring_26'),
       ($1,'qr_scan','/site/${d.slug}/property/' || $2::text,$2::uuid,'qr',null)`,
      [accountId, listingIds[0]],
    );

    const [waTpl] = await sql<{ id: string }>(
      `insert into campaign_message_templates (account_id, channel, name, body, description)
       values ($1,'whatsapp','Inventory welcome',
         'Hi {{name}}, this is {{business}}. Fresh listings in {{city}} match your brief — reply YES for options today.',
         'WhatsApp blast for CRM customers')
       returning id`,
      [accountId],
    );
    await sql(
      `insert into campaign_message_templates (account_id, channel, name, subject, body, description)
       values ($1,'email','Weekly shortlist',
         '{{business}}: new homes in {{city}}',
         'Hi {{name}},\n\nWe shortlisted properties for your budget. Reply to schedule a visit.\n\n— {{business}}',
         'Email nurture')`,
      [accountId],
    );
    await sql(
      `insert into campaign_message_templates (account_id, channel, name, body, description)
       values ($1,'sms','Visit reminder',
         'Hi {{name}}, {{business}}: property visit slots open this week. Call us to book.',
         'Short SMS nudge')`,
      [accountId],
    );

    const [msgCampaign] = await sql<{ id: string }>(
      `insert into marketing_campaigns (
         account_id, name, source, medium, campaign_key, listing_id, landing_path, spend_inr,
         channel, template_id, status, scheduled_at, message_body, audience_source, audience_count, skip_no_consent
       ) values (
         $1,$2,'whatsapp','message',$3,$4,$5,0,
         'whatsapp',$6,'scheduled', now() - interval '1 minute',
         'Hi {{name}}, this is {{business}}. Fresh listings in {{city}} match your brief — reply YES for options today.',
         'system_leads', 3, true
       )
       returning id`,
      [
        accountId,
        `${d.city} WhatsApp inventory`,
        `wa_inventory_${d.slug}`,
        listingIds[0],
        `/site/${d.slug}`,
        waTpl.id,
      ],
    );

    for (let i = 0; i < Math.min(3, leadIds.length); i++) {
      const ld = leadDefs[i];
      await sql(
        `insert into campaign_audience (account_id, campaign_id, lead_id, name, phone, email, status)
         values ($1,$2,$3,$4,$5,$6,'queued')`,
        [
          accountId,
          msgCampaign.id,
          leadIds[i],
          ld.name,
          demoLeadPhone(DEALERS.indexOf(d), i),
          `${ld.name.split(" ")[0].toLowerCase()}@example.com`,
        ],
      );
    }

    await sql(
      `insert into jobs (account_id, name, job_type, enabled, config)
       values ($1,'Lead qualification','qualify',true,'{}'::jsonb),
              ($1,'Visit reminders','reminders',true,'{}'::jsonb)`,
      [accountId],
    );
  }

  await ensurePortalUsers();

  await sql(
    `insert into system_errors (source, message, meta)
     values ('n8n','Demo: template send delayed', '{"opportunity":true}'::jsonb)`,
  );

  // Portal rows after core seed (keeps dealer bootstrap free of heavy adapter imports).
  await ensurePortalIntegrations();

  // Call campaigns mock data for demo dealers (idempotent).
  try {
    const { ensureVoiceDemoForDemoAccounts } = await import("@/lib/voice/seed-demo");
    await ensureVoiceDemoForDemoAccounts();
  } catch {
    /* voice schema optional on older DBs */
  }
}

/** Demo portal integration rows — tenant-isolated, Demo Mode only. */
export async function ensurePortalIntegrations() {
  const { PORTAL_SEED_CATALOG } = await import("./integrations/portals/catalog");
  const accounts = await sql<{ id: string }>(
    `select id from accounts where slug in ('aura-estates','nestfind','sharma-properties')`,
  );
  for (const account of accounts) {
    for (const entry of PORTAL_SEED_CATALOG) {
      const existing = await sqlOne<{ id: string }>(
        `select id from portal_accounts where account_id=$1 and portal_code=$2`,
        [account.id, entry.code],
      );
      if (existing) continue;
      const inserted = await sqlOne<{ id: string }>(
        `insert into portal_accounts
          (account_id, portal_code, display_name, mode, connection_status, api_available,
           can_publish, can_sync_leads, setup_notes, config)
         values ($1,$2,$3,'demo','demo_mode',$4,$5,$6,$7,$8::jsonb)
         returning id`,
        [
          account.id,
          entry.code,
          entry.name,
          entry.capabilities.publishProperty || entry.capabilities.webhookLeads,
          entry.capabilities.publishProperty,
          entry.capabilities.webhookLeads ||
            entry.capabilities.apiLeads ||
            entry.capabilities.emailLeads,
          entry.setupNotes,
          JSON.stringify({ strategy: entry.strategy }),
        ],
      );
      if (!inserted?.id) continue;
      await sql(
        `insert into portal_integrations
          (account_id, portal_account_id, portal_code, strategy, capabilities, enabled, config)
         values ($1,$2,$3,$4,$5::jsonb,true,'{}'::jsonb)
         on conflict (account_id, portal_code) do nothing`,
        [
          account.id,
          inserted.id,
          entry.code,
          entry.strategy,
          JSON.stringify(entry.capabilities),
        ],
      );
    }
  }
}

/** Demo logins — architecture: dealer_admin locked to account_id; super_admin has no tenant. */
export async function ensurePortalUsers() {
  const { isDemoBootstrapAllowed } = await import("@/lib/security/demo-bootstrap");
  if (!isDemoBootstrapAllowed()) {
    return;
  }
  const dealers = [
    {
      slug: "aura-estates",
      email: "meera@auraestates.in",
      name: "Meera Kapoor",
      password: "demo1234",
    },
    {
      // Sambhal team login for showing the product in demos (same demo tenant).
      slug: "aura-estates",
      email: "naman.rampal@sambhal.in",
      name: "Naman Rampal",
      password: "demo1234",
    },
    {
      slug: "nestfind",
      email: "arjun@nestfind.in",
      name: "Arjun Patel",
      password: "demo1234",
    },
    {
      slug: "sharma-properties",
      email: "rakesh@sharmaproperties.in",
      name: "Rakesh Sharma",
      password: "demo1234",
    },
  ];

  for (const d of dealers) {
    const account = await sqlOne<{ id: string }>(`select id from accounts where slug = $1`, [
      d.slug,
    ]);
    if (!account) continue;
    const existing = await sqlOne(`select id from portal_users where lower(email) = lower($1)`, [
      d.email,
    ]);
    if (existing) continue;
    await sql(
      `insert into portal_users (email, name, password_hash, role, account_id, active)
       values ($1,$2,$3,'dealer_admin',$4,true)`,
      [d.email, d.name, hashPassword(d.password), account.id],
    );
  }

  const adminEmail =
    process.env.BOOTSTRAP_ADMIN_EMAIL?.trim() || "admin@sambhalhub.in";
  const adminPassword = process.env.BOOTSTRAP_ADMIN_PASSWORD?.trim() || "";
  const adminExisting = await sqlOne(
    `select id from portal_users where lower(email) = lower($1)`,
    [adminEmail],
  );
  if (!adminExisting) {
    if (!adminPassword || adminPassword.length < 8) {
      console.warn(
        "[sambhal] ensurePortalUsers: set BOOTSTRAP_ADMIN_PASSWORD (≥8) to create super admin",
      );
    } else {
      await sql(
        `insert into portal_users (email, name, password_hash, role, account_id, active)
         values ($1,$2,$3,'super_admin',null,true)`,
        [adminEmail, "Sambhal Super Admin", hashPassword(adminPassword)],
      );
    }
  }

  // Lightweight Demo Realty pilot login (full sample inventory via POST /api/demo/ensure-pilot).
  await ensurePilotLogin();
}

/** Minimal pilot account + login so every serverless instance can authenticate. */
export async function ensurePilotLogin() {
  const { isDemoBootstrapAllowed } = await import("@/lib/security/demo-bootstrap");
  if (!isDemoBootstrapAllowed()) {
    return;
  }
  const {
    PILOT_SLUG,
    PILOT_OWNER,
    PILOT_BUSINESS,
    resolvePilotEmail,
    resolvePilotPassword,
  } = await import("./demo/pilot-credentials");

  const email = resolvePilotEmail();
  const password = resolvePilotPassword();
  if (!email || !password) {
    console.warn(
      "[sambhal] ensurePilotLogin skipped: set BOOTSTRAP_PILOT_EMAIL and BOOTSTRAP_PILOT_PASSWORD",
    );
    return;
  }

  let account = await sqlOne<{ id: string }>(`select id from accounts where slug = $1`, [PILOT_SLUG]);
  if (!account) {
    account = await sqlOne<{ id: string }>(
      `insert into accounts
        (slug, product_name, status, owner_email, billing_email, is_demo,
         subscription_plan, subscription_status)
       values ($1,'Sambhal Property','active',$2,$2,true,'growth','active')
       returning id`,
      [PILOT_SLUG, email],
    );
    if (account) {
      await sql(
        `insert into dealer_profiles
          (account_id, business_name, owner_name, mobile, whatsapp_number, email,
           city, state, description, onboarding_step, onboarding_completed)
         values ($1,$2,$3,'910000040001','910000040001',$4,'Bengaluru','Karnataka',$5,6,true)`,
        [
          account.id,
          PILOT_BUSINESS,
          PILOT_OWNER,
          email,
          "[FICTIONAL DEMO DATA] Demo Realty pilot tenant",
        ],
      );
      await sql(
        `insert into usage_caps (account_id) values ($1) on conflict (account_id) do nothing`,
        [account.id],
      );
    }
  }
  if (!account) return;

  const existing = await sqlOne(`select id from portal_users where lower(email) = lower($1)`, [
    email,
  ]);
  if (existing) return;

  const user = await sqlOne<{ id: string }>(
    `insert into portal_users (email, name, password_hash, role, account_id, active)
     values ($1,$2,$3,'dealer_admin',$4,true)
     returning id`,
    [email, PILOT_OWNER, hashPassword(password), account.id],
  );
  if (user) {
    await sql(`update accounts set owner_user_id=$2 where id=$1`, [account.id, user.id]);
  }
}

function listingsFor(d: DealerSeed) {
  if (d.city === "Mumbai") {
    return [
      { code: "AE-101", title: "Sea-facing 4BHK in Worli", type: "Apartment", listingType: "buy", category: "residential", locality: "Worli", address: "Worli Sea Face", price: 185000000, bhk: 4, baths: 4, area: 2800, carpet: 2400, builtup: 2800, furnishing: "Semi-furnished", floor: "18", totalFloors: 32, amenities: ["Pool", "Gym", "Sea view", "Clubhouse"], description: "Corner sea-facing residence with private deck.", images: [IMG.luxury1, IMG.luxury2], availability: "ready_to_move", featured: true, source: "manual" },
      { code: "AE-102", title: "Designer 3BHK in Bandra West", type: "Apartment", listingType: "buy", category: "residential", locality: "Bandra", address: "Perry Cross Road", price: 92000000, bhk: 3, baths: 3, area: 1650, carpet: 1450, builtup: 1650, furnishing: "Furnished", floor: "9", totalFloors: 16, amenities: ["Parking", "Security", "Garden"], description: "Boutique building near Linking Road.", images: [IMG.apt1, IMG.apt2], availability: "available", featured: true, source: "manual" },
      { code: "AE-103", title: "Juhu villa with private lawn", type: "Villa", listingType: "buy", category: "residential", locality: "Juhu", address: "Juhu Tara Road", price: 240000000, bhk: 5, baths: 5, area: 4500, carpet: 4000, builtup: 4500, furnishing: "Unfurnished", floor: "G", totalFloors: 2, amenities: ["Lawn", "Servant room", "Parking"], description: "Independent villa for family living.", images: [IMG.villa1, IMG.villa2], availability: "available", featured: false, source: "sheet" },
      { code: "AE-104", title: "Furnished 2BHK for rent in Bandra", type: "Apartment", listingType: "rent", category: "residential", locality: "Bandra", address: "Pali Hill", price: 120000, bhk: 2, baths: 2, area: 980, carpet: 850, builtup: 980, furnishing: "Furnished", floor: "4", totalFloors: 8, amenities: ["Lift", "Security"], description: "Ready-to-move rental near cafes.", images: [IMG.apt3], availability: "ready_to_move", featured: false, source: "manual" },
      { code: "AE-105", title: "Commercial office in Lower Parel", type: "Office", listingType: "lease", category: "commercial", locality: "Lower Parel", address: "Senapati Bapat Marg", price: 450000, bhk: null, baths: 2, area: 2200, carpet: 2000, builtup: 2200, furnishing: "Semi-furnished", floor: "12", totalFloors: 25, amenities: ["Reception", "Parking", "Power backup"], description: "Grade-A tower floor plate.", images: [IMG.office1, IMG.office2], availability: "available", featured: true, source: "csv" },
    ];
  }
  if (d.city === "Pune") {
    return [
      { code: "NF-201", title: "Spacious 3BHK in Baner", type: "Apartment", listingType: "buy", category: "residential", locality: "Baner", address: "Baner Road", price: 14500000, bhk: 3, baths: 3, area: 1450, carpet: 1250, builtup: 1450, furnishing: "Semi-furnished", floor: "7", totalFloors: 14, amenities: ["Gym", "Pool", "Clubhouse"], description: "Family apartment near IT parks.", images: [IMG.apt1, IMG.apt2], availability: "ready_to_move", featured: true, source: "manual" },
      { code: "NF-202", title: "2BHK in Kharadi for rent", type: "Apartment", listingType: "rent", category: "residential", locality: "Kharadi", address: "EON Free Zone", price: 32000, bhk: 2, baths: 2, area: 980, carpet: 860, builtup: 980, furnishing: "Furnished", floor: "5", totalFloors: 18, amenities: ["Parking", "Security"], description: "Ideal for working professionals.", images: [IMG.apt3], availability: "available", featured: true, source: "sheet" },
      { code: "NF-203", title: "Under construction 4BHK villa", type: "Villa", listingType: "buy", category: "residential", locality: "Koregaon Park", address: "North Main Road", price: 38000000, bhk: 4, baths: 4, area: 3200, carpet: 2800, builtup: 3200, furnishing: "Unfurnished", floor: "G", totalFloors: 3, amenities: ["Garden", "Parking"], description: "Possession in 10 months.", images: [IMG.villa1], availability: "under_construction", featured: false, source: "manual" },
      { code: "NF-204", title: "Retail shop in Aundh", type: "Shop", listingType: "lease", category: "commercial", locality: "Aundh", address: "IT Road", price: 85000, bhk: null, baths: 1, area: 650, carpet: 600, builtup: 650, furnishing: "Bare shell", floor: "G", totalFloors: 4, amenities: ["Frontage", "Parking"], description: "High footfall retail frontage.", images: [IMG.office2], availability: "available", featured: false, source: "manual" },
      { code: "NF-205", title: "Budget 1BHK in Wakad", type: "Apartment", listingType: "buy", category: "residential", locality: "Wakad", address: "Hinjewadi Road", price: 5200000, bhk: 1, baths: 1, area: 580, carpet: 510, builtup: 580, furnishing: "Semi-furnished", floor: "3", totalFloors: 11, amenities: ["Lift", "Security"], description: "Affordable first home near Hinjewadi.", images: [IMG.apt2], availability: "available", featured: true, source: "csv" },
    ];
  }
  return [
    { code: "SP-301", title: "3BHK in Dwarka Sector 12", type: "Apartment", listingType: "buy", category: "residential", locality: "Dwarka", address: "Sector 12", price: 16500000, bhk: 3, baths: 3, area: 1550, carpet: 1350, builtup: 1550, furnishing: "Semi-furnished", floor: "6", totalFloors: 12, amenities: ["Park", "Security", "Parking"], description: "Well-connected family apartment.", images: [IMG.apt1, IMG.luxury3], availability: "ready_to_move", featured: true, source: "manual" },
    { code: "SP-302", title: "Builder floor in Saket", type: "Builder Floor", listingType: "buy", category: "residential", locality: "Saket", address: "Saket Block C", price: 28500000, bhk: 4, baths: 4, area: 2400, carpet: 2100, builtup: 2400, furnishing: "Unfurnished", floor: "2", totalFloors: 3, amenities: ["Terrace", "Parking"], description: "Independent builder floor with terrace.", images: [IMG.villa2], availability: "available", featured: true, source: "manual" },
    { code: "SP-303", title: "Office space in Cyber City", type: "Office", listingType: "lease", category: "commercial", locality: "Gurugram", address: "DLF Cyber City", price: 320000, bhk: null, baths: 2, area: 1800, carpet: 1650, builtup: 1800, furnishing: "Furnished", floor: "8", totalFloors: 20, amenities: ["Reception", "Parking", "Cafeteria"], description: "Ready office for growing teams.", images: [IMG.office1], availability: "available", featured: false, source: "sheet" },
    { code: "SP-304", title: "2BHK rent near Metro", type: "Apartment", listingType: "rent", category: "residential", locality: "Dwarka", address: "Sector 21", price: 28000, bhk: 2, baths: 2, area: 900, carpet: 800, builtup: 900, furnishing: "Furnished", floor: "4", totalFloors: 9, amenities: ["Metro access", "Security"], description: "Walking distance to metro station.", images: [IMG.apt3], availability: "ready_to_move", featured: false, source: "manual" },
    { code: "SP-305", title: "Plot in Sector 57 Gurugram", type: "Plot", listingType: "buy", category: "residential", locality: "Gurugram", address: "Sector 57", price: 42000000, bhk: null, baths: null, area: 250, carpet: null, builtup: null, furnishing: null, floor: null, totalFloors: null, amenities: ["Corner plot"], description: "Freehold residential plot.", images: [IMG.luxury2], availability: "available", featured: true, source: "manual" },
  ];
}
