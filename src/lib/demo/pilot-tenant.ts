/**
 * Isolated dealer pilot / demo tenant for pre-production demonstrations.
 * Never touches production dealer rows other than the dedicated pilot slug.
 * Login email/password come from env only — see pilot-credentials.ts.
 */
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { hashPassword } from "@/lib/password";
import { createBrand, createProject } from "@/lib/brands";
import { ensureDemoSubscription } from "@/lib/billing/subscriptions";
import { ensureSubscriptionPlans } from "@/lib/billing/plans";
import { logInfo } from "@/lib/observability/logger";
import {
  PILOT_BUSINESS,
  PILOT_MARK,
  PILOT_OWNER,
  PILOT_SLUG,
  resolvePilotEmail,
  resolvePilotPassword,
} from "@/lib/demo/pilot-credentials";

export {
  getPilotCredentialsOrThrow,
  PILOT_BUSINESS,
  PILOT_MARK,
  PILOT_OWNER,
  PILOT_SLUG,
  resolvePilotEmail,
  resolvePilotPassword,
} from "@/lib/demo/pilot-credentials";

const IMG = [
  "https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?w=1200&q=80",
  "https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?w=1200&q=80",
  "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?w=1200&q=80",
  "https://images.unsplash.com/photo-1564013799919-ab600027ffc6?w=1200&q=80",
  "https://images.unsplash.com/photo-1497366216548-37526070297c?w=1200&q=80",
];

const PROJECTS = [
  {
    name: "Green Valley Residency",
    locality: "Whitefield",
    type: "residential",
    priceMin: 6500000,
    priceMax: 12500000,
  },
  {
    name: "Urban Heights",
    locality: "Indiranagar",
    type: "residential",
    priceMin: 9500000,
    priceMax: 22000000,
  },
  {
    name: "Premium Villas",
    locality: "Sarjapur",
    type: "residential",
    priceMin: 18000000,
    priceMax: 45000000,
  },
] as const;

const LEAD_NAMES = [
  "Aarav Sample",
  "Diya Example",
  "Kabir Fiction",
  "Ananya Demo",
  "Vivaan Test",
  "Ira Placeholder",
  "Reyansh Mock",
  "Sara Staging",
];

export async function getPilotAccount() {
  return sqlOne<{
    id: string;
    slug: string;
    is_demo: boolean;
    status: string;
    product_name: string;
  }>(`select id, slug, is_demo, status, product_name from accounts where slug=$1`, [PILOT_SLUG]);
}

/**
 * Destructive reset of the pilot tenant only.
 * Requires confirm=true and account.is_demo (or missing account).
 */
export async function resetPilotTenant(opts?: { confirm?: boolean }) {
  if (!opts?.confirm) {
    return { ok: false as const, error: "confirm_required" };
  }
  if (process.env.ALLOW_DEMO_PILOT_RESET === "false") {
    return { ok: false as const, error: "reset_disabled" };
  }

  await ensureSeeded();
  const existing = await getPilotAccount();
  if (existing && !existing.is_demo) {
    return { ok: false as const, error: "refusing_non_demo_account" };
  }
  if (existing) {
    // Cascade deletes tenant-scoped rows via FKs
    await sql(`delete from accounts where id=$1 and is_demo=true and slug=$2`, [
      existing.id,
      PILOT_SLUG,
    ]);
    logInfo("demo.pilot_reset", { slug: PILOT_SLUG, account_id: existing.id });
  }
  return { ok: true as const, deleted: Boolean(existing) };
}

export async function ensurePilotTenant(opts?: {
  reset?: boolean;
  skipSeed?: boolean;
  /** Empty-DB dump bootstrap may force-create even on production-like hosts. */
  force?: boolean;
  /** Optional overrides (otherwise env BOOTSTRAP_PILOT_* / PILOT_*). */
  email?: string;
  password?: string;
}) {
  const { isDemoBootstrapAllowed } = await import("@/lib/security/demo-bootstrap");
  if (!opts?.force && !isDemoBootstrapAllowed()) {
    return { ok: false as const, error: "demo_seed_blocked_on_production_like_host" };
  }
  // skipSeed when invoked from ensureSeeded itself (avoids deadlock on the seed promise)
  if (!opts?.skipSeed) {
    await ensureSeeded();
  }
  await ensureSubscriptionPlans();

  const email = opts?.email?.trim() || resolvePilotEmail();
  const password = opts?.password?.trim() || resolvePilotPassword();
  if (!email || !password) {
    return { ok: false as const, error: "pilot_credentials_missing_in_env" };
  }

  if (opts?.reset) {
    const reset = await resetPilotTenant({ confirm: true });
    if (!reset.ok) return reset;
  }

  let account = await getPilotAccount();
  if (account) {
    const counts = await pilotCounts(account.id);
    // Shell account from ensurePilotLogin has login but no sample inventory —
    // drop and recreate with the full pilot dataset.
    if ((counts?.listings ?? 0) === 0 && account.is_demo) {
      await sql(`delete from accounts where id=$1 and is_demo=true and slug=$2`, [
        account.id,
        PILOT_SLUG,
      ]);
      account = null;
    } else {
      return {
        ok: true as const,
        created: false,
        account,
        user: await sqlOne<{ id: string; email: string }>(
          `select id, email from portal_users where account_id=$1 and lower(email)=lower($2)`,
          [account.id, email],
        ),
        counts,
        credentials: {
          email,
          password,
          slug: PILOT_SLUG,
          microsite: `/site/${PILOT_SLUG}`,
        },
      };
    }
  }

  account = await sqlOne<{
    id: string;
    slug: string;
    is_demo: boolean;
    status: string;
    product_name: string;
  }>(
    `insert into accounts
      (slug, product_name, status, owner_email, billing_email, is_demo,
       subscription_plan, subscription_status)
     values ($1,$2,'active',$3,$3,true,'growth','active')
     returning id, slug, is_demo, status, product_name`,
    [PILOT_SLUG, "Sambhal Property", email],
  );
  if (!account) return { ok: false as const, error: "account_create_failed" };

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
      `${PILOT_MARK} Pilot dealer for property-dealer demonstrations. All contacts are fictional.`,
    ],
  );

  await sql(
    `insert into account_config (account_id, business_type) values ($1,'agency')
     on conflict (account_id) do nothing`,
    [account.id],
  );
  await sql(
    `insert into account_wa (account_id, connection_status, mode, phone_number_id, display_number)
     values ($1,'disconnected','demo','demo-pilot-wa','910000040001')
     on conflict (account_id) do update set mode='demo', updated_at=now()`,
    [account.id],
  );
  await sql(
    `insert into microsite_settings
      (account_id, template_id, primary_color, accent_color, hero_title, hero_subtitle,
       about_text, contact_phone, contact_email, contact_whatsapp, published, seo_title, seo_description)
     values ($1,'professional','#0F3D2E','#C4A35A',$2,$3,$4,'910000040001',$5,'910000040001',true,$6,$7)
     on conflict (account_id) do update set published=true, updated_at=now()`,
    [
      account.id,
      "Demo Realty — homes worth visiting",
      `${PILOT_MARK} Curated sample inventory for dealer walkthroughs.`,
      `${PILOT_MARK} Demo Realty is a fictional agency used only for Sambhal product demonstrations.`,
      email,
      "Demo Realty | Sample Properties",
      `${PILOT_MARK} Fictional microsite for pilot demos.`,
    ],
  );
  await sql(
    `insert into usage_caps (account_id) values ($1) on conflict (account_id) do nothing`,
    [account.id],
  );

  const user = await sqlOne<{ id: string; email: string }>(
    `insert into portal_users (email, name, password_hash, role, account_id, active)
     values ($1,$2,$3,'dealer_admin',$4,true)
     returning id, email`,
    [email, PILOT_OWNER, hashPassword(password), account.id],
  );
  if (user) {
    await sql(`update accounts set owner_user_id=$2 where id=$1`, [account.id, user.id]);
  }

  await ensureDemoSubscription(account.id, "growth");

  // Brand (explicit pilot brand; may coexist with any default)
  const brand = await createBrand(account.id, {
    name: "Demo Realty Properties",
    slug: "demo-realty-properties",
    primary_color: "#0F3D2E",
    accent_color: "#C4A35A",
    contact_phone: "910000040001",
    contact_email: email,
    contact_whatsapp: "910000040001",
    description: `${PILOT_MARK} Sample multi-project brand for dealer demos.`,
    is_default: true,
  });
  if (!brand) return { ok: false as const, error: "brand_create_failed" };

  const projectRows = [];
  for (const p of PROJECTS) {
    const row = await createProject(account.id, {
      brand_id: brand.id,
      name: p.name,
      project_type: p.type,
      city: "Bengaluru",
      locality: p.locality,
      state: "Karnataka",
      pincode: "560066",
      address: `${p.locality}, Bengaluru ${PILOT_MARK}`,
      price_min: p.priceMin,
      price_max: p.priceMax,
      amenities: ["Clubhouse", "Parking", "Security"],
      gallery: [IMG[0], IMG[1]],
      description: `${PILOT_MARK} Sample project for demonstration only.`,
      location_highlights: `${PILOT_MARK} Near schools and IT parks (fictional).`,
      published: true,
    });
    projectRows.push(row);
  }

  // 25 listings across projects
  for (let i = 0; i < 25; i++) {
    const project = projectRows[i % projectRows.length];
    const bhk = (i % 4) + 1;
    const listingType = i % 7 === 0 ? "rent" : "buy";
    const price =
      listingType === "rent"
        ? 25000 + i * 1500
        : (project?.price_min || 7000000) + i * 250000;
    const code = `DR-${String(100 + i).padStart(3, "0")}`;
    await sql(
      `insert into listings (
         account_id, brand_id, project_id, property_code, title, property_type, listing_type,
         category, city, locality, address, price, negotiable, bhk, bathrooms, area, area_unit,
         furnishing, floor_no, total_floors, amenities, description, images, availability,
         featured, active, source
       ) values (
         $1,$2,$3,$4,$5,'Apartment',$6,'residential','Bengaluru',$7,$8,$9,true,$10,$11,$12,'sqft',
         $13,$14,18,$15::text[],$16,$17::text[],'ready_to_move',$18,true,'manual'
       )`,
      [
        account.id,
        brand.id,
        project?.id || null,
        code,
        `${bhk}BHK ${project?.name || "Home"} · Unit ${i + 1} ${PILOT_MARK}`,
        listingType,
        project?.locality || "Whitefield",
        `${project?.locality || "Whitefield"}, Bengaluru`,
        price,
        bhk,
        Math.max(1, bhk - 1),
        650 + bhk * 200,
        i % 2 === 0 ? "Semi-furnished" : "Furnished",
        String((i % 12) + 1),
        ["Parking", "Lift", "Security"],
        `${PILOT_MARK} Sample inventory unit. Not a real listing.`,
        [IMG[i % IMG.length], IMG[(i + 1) % IMG.length]],
        i < 5,
      ],
    );
  }

  for (let i = 0; i < LEAD_NAMES.length; i++) {
    // Fictional: national number starts with 0, so it can never be dialled.
    const mobile = `910000041${String(i).padStart(3, "0")}`;
    await sql(
      `insert into leads (
         account_id, brand_id, name, mobile, whatsapp_number, email, intent, message,
         source, source_channel, status, priority, consent, whatsapp_consent
       ) values (
         $1,$2,$3,$4,$4,$5,'buy',$6,'website','website',$7,'medium',true,true
       )`,
      [
        account.id,
        brand.id,
        LEAD_NAMES[i],
        mobile,
        `lead${i}@example.invalid`,
        `${PILOT_MARK} Sample enquiry about ${PROJECTS[i % PROJECTS.length].name}.`,
        i % 3 === 0 ? "new" : i % 3 === 1 ? "contacted" : "follow_up_required",
      ],
    );
  }

  // Call campaigns mock data (mock provider only — no PSTN)
  try {
    const { ensureVoiceDemoData } = await import("@/lib/voice/seed-demo");
    await ensureVoiceDemoData(account.id);
  } catch {
    /* voice schema may not be migrated yet */
  }

  // Simulated WhatsApp bot config (never live Meta send)
  try {
    await sql(
      `insert into wa_bot_configs (
         account_id, enabled, business_introduction, greeting_style, contact_details
       ) values ($1,true,$2,'friendly',$3)
       on conflict (account_id) do update set
         enabled=true,
         business_introduction=excluded.business_introduction,
         updated_at=now()`,
      [
        account.id,
        `${PILOT_MARK} Welcome to Demo Realty. Reply with BHK or locality. Simulated bot — no live WhatsApp send.`,
        `+91 00000 40001 · ${email} (fictional)`,
      ],
    );
  } catch {
    /* optional schema */
  }

  // Sample inbox conversation for takeover/release demo (simulated)
  try {
    const conv = await sqlOne<{ id: string }>(
      `insert into conversations
         (account_id, wa_id, customer_name, status, inbox_status, control_mode, last_message_at)
       values ($1,'910000040099','Demo Inbox Visitor','open','open','BOT_ACTIVE',now())
       on conflict (account_id, wa_id) do update set last_message_at=now(), control_mode='BOT_ACTIVE'
       returning id`,
      [account.id],
    );
    if (conv?.id) {
      await sql(
        `insert into conversation_messages
           (account_id, conversation_id, direction, body, delivery_status, is_automated)
         values ($1,$2,'inbound',$3,'demo_simulated',false)`,
        [
          account.id,
          conv.id,
          `${PILOT_MARK} Hi, looking for a 2BHK in Whitefield (simulated inbound).`,
        ],
      );
    }
  } catch {
    /* conversations schema may vary */
  }

  logInfo("demo.pilot_created", { account_id: account.id, slug: PILOT_SLUG });

  return {
    ok: true as const,
    created: true,
    account,
    user,
    counts: await pilotCounts(account.id),
    credentials: {
      email,
      password,
      slug: PILOT_SLUG,
      microsite: `/site/${PILOT_SLUG}`,
    },
  };
}

async function pilotCounts(accountId: string) {
  const row = await sqlOne<{
    listings: number;
    leads: number;
    brands: number;
    projects: number;
  }>(
    `select
       (select count(*)::int from listings where account_id=$1) as listings,
       (select count(*)::int from leads where account_id=$1) as leads,
       (select count(*)::int from brands where account_id=$1) as brands,
       (select count(*)::int from projects where account_id=$1) as projects`,
    [accountId],
  );
  return row;
}
