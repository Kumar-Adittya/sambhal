/**
 * Restore the demo logins (idempotent).
 *
 * Makes sure these accounts exist, are active, belong to the right tenant
 * and have the expected password. Safe to run again and again: every row is
 * upserted, so nothing is duplicated and nothing else is touched.
 *
 *   Dealer admin  meera@auraestates.in        demo1234   Aura Estates
 *   Dealer admin  naman.rampal@sambhal.in     demo1234   Aura Estates
 *   Dealer admin  arjun@nestfind.in           demo1234   NestFind
 *   Dealer admin  rakesh@sharmaproperties.in  demo1234   Sharma Properties
 *   Super admin   admin@sambhalhub.in         (BOOTSTRAP_ADMIN_PASSWORD)
 *   Pilot dealer  pilot@demo-realty.example   (BOOTSTRAP_PILOT_PASSWORD)
 *
 * The dealer demo password is already public in src/lib/seed.ts. The super
 * admin and pilot passwords are NOT kept in this public repo: pass them as env
 * vars when you run the script (same convention as dump/seed.ts). If one is
 * missing, that login is skipped with a warning.
 *
 * How it fits the architecture:
 *   - The app reads users with raw SQL from the tables created by
 *     migrations/*.sql (portal_users, accounts, dealer_profiles, usage_caps).
 *     Those tables are not Prisma models, so this script uses Prisma only as
 *     the Postgres connection and writes them with parameterised raw SQL.
 *   - Passwords are hashed with the app's own hashPassword (scrypt
 *     "salt:hash"), the format /api/auth/login verifies.
 *   - Runtime seeding (ensureSeeded) never runs on production-like hosts and
 *     never resets a password, which is why these logins can go missing or
 *     stale on a new database. This script is the explicit, manual fix.
 *
 * Run (local Postgres):
 *   DATABASE_URL=postgresql://... npm run seed:demo-logins
 *
 * Run against a remote database: you must also name its host, so the script
 * can't hit a shared DB by accident:
 *   DATABASE_URL=... SEED_TARGET_HOST=<host from DATABASE_URL> \
 *   BOOTSTRAP_ADMIN_PASSWORD=... BOOTSTRAP_PILOT_PASSWORD=... \
 *   npm run seed:demo-logins
 *
 * Add --dry-run to print what would change without writing.
 */
import { PrismaClient } from "@prisma/client";
import { hashPassword, verifyPassword } from "../src/lib/password";

type Tenant = {
  slug: string;
  business: string;
  owner: string;
  email: string;
  city: string;
  phone: string; // fictional +91 0xxxx numbers only (see demo phone rule)
};

type Login = {
  email: string;
  name: string;
  role: "dealer_admin" | "super_admin";
  tenantSlug: string | null;
  password: string;
};

const TENANTS: Tenant[] = [
  { slug: "aura-estates", business: "Aura Estates", owner: "Meera Kapoor", email: "meera@auraestates.in", city: "Mumbai", phone: "910000010001" },
  { slug: "nestfind", business: "NestFind Realty", owner: "Arjun Patel", email: "arjun@nestfind.in", city: "Pune", phone: "910000010002" },
  { slug: "sharma-properties", business: "Sharma Properties", owner: "Rakesh Sharma", email: "rakesh@sharmaproperties.in", city: "Delhi", phone: "910000010003" },
  { slug: "demo-realty", business: "Demo Realty", owner: "Priya Demo", email: "pilot@demo-realty.example", city: "Bengaluru", phone: "910000040001" },
];

const DEALER_DEMO_PASSWORD = "demo1234";

function env(...names: string[]) {
  for (const n of names) {
    const v = process.env[n]?.trim();
    if (v) return v;
  }
  return "";
}

function buildLogins(): { logins: Login[]; skipped: string[] } {
  const logins: Login[] = [
    { email: "meera@auraestates.in", name: "Meera Kapoor", role: "dealer_admin", tenantSlug: "aura-estates", password: DEALER_DEMO_PASSWORD },
    { email: "naman.rampal@sambhal.in", name: "Naman Rampal", role: "dealer_admin", tenantSlug: "aura-estates", password: DEALER_DEMO_PASSWORD },
    { email: "arjun@nestfind.in", name: "Arjun Patel", role: "dealer_admin", tenantSlug: "nestfind", password: DEALER_DEMO_PASSWORD },
    { email: "rakesh@sharmaproperties.in", name: "Rakesh Sharma", role: "dealer_admin", tenantSlug: "sharma-properties", password: DEALER_DEMO_PASSWORD },
  ];
  const skipped: string[] = [];

  const adminEmail = env("BOOTSTRAP_ADMIN_EMAIL") || "admin@sambhalhub.in";
  const adminPassword = env("BOOTSTRAP_ADMIN_PASSWORD");
  if (adminPassword.length >= 8) {
    logins.push({ email: adminEmail, name: "Sambhal Super Admin", role: "super_admin", tenantSlug: null, password: adminPassword });
  } else {
    skipped.push(`${adminEmail} (set BOOTSTRAP_ADMIN_PASSWORD, 8+ characters)`);
  }

  const pilotEmail = env("BOOTSTRAP_PILOT_EMAIL", "PILOT_EMAIL") || "pilot@demo-realty.example";
  const pilotPassword = env("BOOTSTRAP_PILOT_PASSWORD", "PILOT_PASSWORD");
  if (pilotPassword.length >= 8) {
    logins.push({ email: pilotEmail, name: "Priya Demo", role: "dealer_admin", tenantSlug: "demo-realty", password: pilotPassword });
  } else {
    skipped.push(`${pilotEmail} (set BOOTSTRAP_PILOT_PASSWORD, 8+ characters)`);
  }
  return { logins, skipped };
}

function assertSafeTarget(databaseUrl: string) {
  let host = "";
  try {
    host = new URL(databaseUrl).hostname;
  } catch {
    throw new Error("DATABASE_URL is not a valid postgres URL");
  }
  const local = ["localhost", "127.0.0.1", "::1", "postgres", "db"].includes(host);
  if (local) return host;
  const confirmed = process.env.SEED_TARGET_HOST?.trim();
  if (confirmed !== host) {
    throw new Error(
      `Refusing to write to remote host "${host}". Re-run with SEED_TARGET_HOST=${host} if you really mean this database.`,
    );
  }
  return host;
}

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) throw new Error("DATABASE_URL is required");
  const host = assertSafeTarget(databaseUrl);

  const prisma = new PrismaClient();
  try {
    // Architecture check: the tables this script writes must already exist
    // (created by `npm run migrate` / migrations/*.sql). Never create schema here.
    const tables = await prisma.$queryRaw<{ t: string }[]>`
      select table_name as t from information_schema.tables
      where table_schema = current_schema()
        and table_name in ('accounts','portal_users','dealer_profiles','usage_caps')`;
    const have = new Set(tables.map((r) => r.t));
    const missing = ["accounts", "portal_users", "dealer_profiles", "usage_caps"].filter((t) => !have.has(t));
    if (missing.length) {
      throw new Error(`Missing tables: ${missing.join(", ")}. Run the app migrations first (npm run migrate).`);
    }

    const { logins, skipped } = buildLogins();
    const neededSlugs = new Set(logins.map((l) => l.tenantSlug).filter(Boolean) as string[]);
    console.log(`Target: ${host}${dryRun ? " (dry run)" : ""}`);

    const accountIds = new Map<string, string>();
    for (const t of TENANTS.filter((x) => neededSlugs.has(x.slug))) {
      const found = await prisma.$queryRaw<{ id: string }[]>`select id::text from accounts where slug = ${t.slug}`;
      if (found[0]) {
        accountIds.set(t.slug, found[0].id);
        console.log(`tenant ok       ${t.slug}`);
        continue;
      }
      if (dryRun) {
        console.log(`tenant create   ${t.slug}`);
        continue;
      }
      const created = await prisma.$queryRaw<{ id: string }[]>`
        insert into accounts (slug, product_name, status, owner_email, is_demo, subscription_plan)
        values (${t.slug}, 'Sambhal Property', 'active', ${t.email}, true, 'growth')
        on conflict (slug) do update set slug = excluded.slug
        returning id::text`;
      const id = created[0].id;
      await prisma.$executeRaw`
        insert into dealer_profiles
          (account_id, business_name, owner_name, mobile, whatsapp_number, email, city,
           description, onboarding_step, onboarding_completed)
        values (${id}::uuid, ${t.business}, ${t.owner}, ${t.phone}, ${t.phone}, ${t.email}, ${t.city},
                ${"[FICTIONAL DEMO DATA] " + t.business}, 6, true)
        on conflict (account_id) do nothing`;
      await prisma.$executeRaw`insert into usage_caps (account_id) values (${id}::uuid) on conflict (account_id) do nothing`;
      accountIds.set(t.slug, id);
      console.log(`tenant created  ${t.slug}`);
    }

    for (const l of logins) {
      const accountId = l.tenantSlug ? accountIds.get(l.tenantSlug) ?? null : null;
      const rows = await prisma.$queryRaw<
        { id: string; password_hash: string; active: boolean; role: string; account_id: string | null }[]
      >`select id::text, password_hash, active, role, account_id::text from portal_users where lower(email) = lower(${l.email})`;
      const existing = rows[0];
      const passwordOk = existing ? verifyPassword(l.password, existing.password_hash) : false;
      const inSync =
        existing && passwordOk && existing.active && existing.role === l.role &&
        (existing.account_id ?? null) === (accountId ?? null);
      if (inSync) {
        console.log(`login ok        ${l.email}`);
        continue;
      }
      const action = existing ? "login repaired " : "login created  ";
      if (dryRun) {
        console.log(`${action} ${l.email}${existing ? ` (password ${passwordOk ? "ok" : "wrong"}, active ${existing.active})` : ""}`);
        continue;
      }
      if (l.role === "dealer_admin" && !accountId) {
        console.warn(`skip            ${l.email}: tenant ${l.tenantSlug} missing`);
        continue;
      }
      await prisma.$executeRaw`
        insert into portal_users (email, name, password_hash, role, account_id, active)
        values (${l.email}, ${l.name}, ${hashPassword(l.password)}, ${l.role}, ${accountId}::uuid, true)
        on conflict (email) do update set
          password_hash = excluded.password_hash,
          role = excluded.role,
          account_id = excluded.account_id,
          active = true,
          updated_at = now()`;
      console.log(`${action} ${l.email}`);
    }

    for (const s of skipped) console.warn(`skipped         ${s}`);
    console.log("Done.");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
