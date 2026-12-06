import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { hashPassword } from "@/lib/password";
import { createSession } from "@/lib/auth";
import { slugify } from "@/lib/utils";
import { ensureSubscriptionPlans } from "@/lib/billing/plans";

export async function isSlugAvailable(slug: string) {
  const normalized = slugify(slug);
  if (!normalized || normalized.length < 2) return false;
  const row = await sqlOne(`select id from accounts where slug=$1`, [normalized]);
  return !row;
}

type CreateDealerInput = {
  email: string;
  password: string;
  agencyName: string;
  ownerName: string;
  mobile: string;
  slug?: string;
  /** When true, mark account as demo (admin-created demo tenants). */
  isDemo?: boolean;
  /** Start as active instead of onboarding (admin-provisioned). */
  activate?: boolean;
};

async function createDealerAccount(input: CreateDealerInput) {
  await ensureSeeded();
  await ensureSubscriptionPlans();

  const email = input.email.trim().toLowerCase();
  const password = input.password;
  const agencyName = input.agencyName.trim();
  const ownerName = input.ownerName.trim();
  const mobile = input.mobile.replace(/\D/g, "");

  if (!email || !password || password.length < 8) {
    return { ok: false as const, error: "invalid_credentials" };
  }
  if (!agencyName || !ownerName || mobile.length < 10) {
    return { ok: false as const, error: "invalid_profile" };
  }

  const existingUser = await sqlOne(`select id from portal_users where lower(email)=$1`, [
    email,
  ]);
  if (existingUser) return { ok: false as const, error: "email_taken" };

  let slug = slugify(input.slug || agencyName);
  if (!slug) slug = `dealer-${Date.now().toString(36)}`;
  const taken = await sqlOne(`select id from accounts where slug=$1`, [slug]);
  if (taken) {
    slug = `${slug}-${Math.random().toString(36).slice(2, 6)}`;
  }

  const status = input.activate ? "active" : "onboarding";
  const subStatus = input.activate ? "active" : "pending";
  const account = await sqlOne<{ id: string; slug: string }>(
    `insert into accounts
      (slug, product_name, status, owner_email, billing_email, is_demo, subscription_plan, subscription_status)
     values ($1,'Sambhal Property',$2,$3,$3,$4,'starter',$5)
     returning id, slug`,
    [slug, status, email, Boolean(input.isDemo), subStatus],
  );
  if (!account) return { ok: false as const, error: "account_create_failed" };

  await sql(
    `insert into dealer_profiles
      (account_id, business_name, owner_name, mobile, whatsapp_number, email,
       onboarding_step, onboarding_completed)
     values ($1,$2,$3,$4,$4,$5,$6,$7)`,
    [
      account.id,
      agencyName,
      ownerName,
      mobile,
      email,
      input.activate ? 6 : 1,
      Boolean(input.activate),
    ],
  );

  await sql(
    `insert into account_config (account_id, business_type) values ($1,'agency')
     on conflict (account_id) do nothing`,
    [account.id],
  );
  await sql(
    `insert into account_wa (account_id, connection_status) values ($1,'disconnected')
     on conflict (account_id) do nothing`,
    [account.id],
  );
  await sql(
    `insert into microsite_settings (account_id, template_id, hero_title, hero_subtitle, published)
     values ($1,'professional',$2,$3,$4)
     on conflict (account_id) do nothing`,
    [account.id, agencyName, `Property experts · ${agencyName}`, Boolean(input.activate)],
  );
  await sql(
    `insert into usage_caps (account_id) values ($1) on conflict (account_id) do nothing`,
    [account.id],
  );
  try {
    await sql(
      `insert into notification_preferences (account_id) values ($1) on conflict do nothing`,
      [account.id],
    );
  } catch {
    /* optional table shape */
  }

  const user = await sqlOne<{ id: string }>(
    `insert into portal_users (email, name, password_hash, role, account_id, active)
     values ($1,$2,$3,'dealer_admin',$4,true)
     returning id`,
    [email, ownerName, hashPassword(password), account.id],
  );
  if (!user) return { ok: false as const, error: "user_create_failed" };

  await sql(`update accounts set owner_user_id=$2 where id=$1`, [account.id, user.id]);

  await sql(
    `insert into billing_events (account_id, event_type, payload, processed)
     values ($1,'account.registered',$2::jsonb,true)`,
    [
      account.id,
      JSON.stringify({ email, slug: account.slug, provisioned_by: input.activate ? "admin" : "self" }),
    ],
  );

  const { ensureDefaultBrand } = await import("@/lib/brands");
  await ensureDefaultBrand(account.id);

  return {
    ok: true as const,
    account_id: account.id,
    slug: account.slug,
    user_id: user.id,
  };
}

export async function registerDealer(input: {
  email: string;
  password: string;
  agencyName: string;
  ownerName: string;
  mobile: string;
  slug?: string;
}) {
  const created = await createDealerAccount(input);
  if (!created.ok) return created;

  const session = await createSession(created.user_id);
  return {
    ok: true as const,
    account_id: created.account_id,
    slug: created.slug,
    user_id: created.user_id,
    session,
  };
}

/** Super-admin provisions a dealer without starting a session as that dealer. */
export async function createTenantByAdmin(input: {
  email: string;
  password: string;
  agencyName: string;
  ownerName: string;
  mobile: string;
  slug?: string;
  isDemo?: boolean;
  activate?: boolean;
}) {
  return createDealerAccount({
    ...input,
    activate: input.activate !== false,
    isDemo: Boolean(input.isDemo),
  });
}

export async function updatePublicOnboarding(
  accountId: string,
  step: number,
  data: Record<string, unknown>,
) {
  await ensureSeeded();
  const profile = (data.profile || {}) as Record<string, unknown>;
  if (Object.keys(profile).length) {
    await sql(
      `update dealer_profiles set
         business_name = coalesce($2, business_name),
         owner_name = coalesce($3, owner_name),
         mobile = coalesce($4, mobile),
         whatsapp_number = coalesce($5, whatsapp_number),
         email = coalesce($6, email),
         business_address = coalesce($7, business_address),
         city = coalesce($8, city),
         state = coalesce($9, state),
         logo_url = coalesce($10, logo_url),
         onboarding_step = greatest(onboarding_step, $11),
         updated_at = now()
       where account_id=$1`,
      [
        accountId,
        profile.business_name ?? null,
        profile.owner_name ?? null,
        profile.mobile ?? null,
        profile.whatsapp_number ?? null,
        profile.email ?? null,
        profile.business_address ?? null,
        profile.city ?? null,
        profile.state ?? null,
        profile.logo_url ?? null,
        step,
      ],
    );
  }

  if (data.slug) {
    const slug = slugify(String(data.slug));
    if (slug) {
      const clash = await sqlOne(
        `select id from accounts where slug=$1 and id<>$2`,
        [slug, accountId],
      );
      if (clash) return { ok: false as const, error: "slug_taken" };
      await sql(`update accounts set slug=$2, updated_at=now() where id=$1`, [
        accountId,
        slug,
      ]);
    }
  }

  if (data.wa && typeof data.wa === "object") {
    const wa = data.wa as Record<string, unknown>;
    await sql(
      `update account_wa set
         display_number = coalesce($2, display_number),
         welcome_message = coalesce($3, welcome_message),
         updated_at = now()
       where account_id=$1`,
      [accountId, wa.display_number ?? null, wa.welcome_message ?? null],
    );
  }

  if (data.complete) {
    await sql(
      `update dealer_profiles set onboarding_completed=true, onboarding_step=$2, updated_at=now()
       where account_id=$1`,
      [accountId, Math.max(step, 11)],
    );
    // Journey 1: completing public onboarding publishes the microsite draft
    await sql(
      `update microsite_settings set published=true, updated_at=now() where account_id=$1`,
      [accountId],
    );
    await sql(
      `update accounts set status='active', updated_at=now()
       where id=$1 and status in ('onboarding','pending','trialing')`,
      [accountId],
    );
    const { ensureDefaultBrand } = await import("@/lib/brands");
    await ensureDefaultBrand(accountId);
  } else {
    await sql(
      `update dealer_profiles set onboarding_step=greatest(onboarding_step,$2), updated_at=now()
       where account_id=$1`,
      [accountId, step],
    );
  }

  return { ok: true as const, step };
}
