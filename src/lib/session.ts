import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  DEMO_ACCOUNT_COOKIE,
  getSessionUser,
  requireDealerAccess,
  type SessionUser,
} from "@/lib/auth";
import { ensureSeeded, sqlOne } from "./db";
import type { Account, DealerProfile } from "./types";
import {
  apiForbidden,
  apiNotFound,
  apiUnauthorized,
  type ApiResult,
} from "@/lib/security/http";

export { DEMO_ACCOUNT_COOKIE } from "@/lib/auth";

/** Per-request memo — avoids duplicate account queries in layout + page. */
export const getCurrentAccount = cache(async () => {
  await ensureSeeded();
  const user = await getSessionUser();
  const jar = await cookies();

  // Dealer admins and agents are locked to their tenant (architecture: account_id isolation)
  if ((user?.role === "dealer_admin" || user?.role === "agent") && user.account_id) {
    return sqlOne<Account>(
      `select id, slug, product_name, status, owner_email, is_demo, subscription_plan, subscription_status
       from accounts where id = $1`,
      [user.account_id],
    );
  }

  // Super admin (or legacy) may use demo account switcher cookie
  const slug = jar.get(DEMO_ACCOUNT_COOKIE)?.value || "aura-estates";
  const account = await sqlOne<Account>(
    `select id, slug, product_name, status, owner_email, is_demo, subscription_plan, subscription_status
     from accounts where slug = $1`,
    [slug],
  );
  if (!account) {
    return sqlOne<Account>(
      `select id, slug, product_name, status, owner_email, is_demo, subscription_plan, subscription_status
       from accounts where slug = 'aura-estates'`,
    );
  }
  return account;
});

/** Per-request memo — layout and every portal page share one context (redirects). */
export const getDealerContext = cache(async () => {
  const user = await requireDealerAccess();
  const account = await getCurrentAccount();
  if (!account) throw new Error("No account available for session");
  const profile = await sqlOne<DealerProfile>(
    `select * from dealer_profiles where account_id = $1`,
    [account.id],
  );
  return { account, profile, user };
});

export type DealerApiContext = {
  account: Account;
  profile: DealerProfile | null;
  user: SessionUser;
};

/**
 * API-safe dealer context: returns 401/403/404 JSON instead of redirecting to /login.
 * Browser page routes must keep using getDealerContext().
 */
export async function getApiDealerContext(): Promise<ApiResult<DealerApiContext>> {
  const user = await getSessionUser();
  if (!user) return apiUnauthorized();
  if (user.role !== "dealer_admin" && user.role !== "super_admin" && user.role !== "agent") {
    return apiForbidden({ role: user.role });
  }
  const account = await getCurrentAccount();
  if (!account) return apiNotFound("account_not_found");
  const profile = await sqlOne<DealerProfile>(
    `select * from dealer_profiles where account_id = $1`,
    [account.id],
  );
  return { ok: true, account, profile, user };
}

/** Super Admin gate for API routes (JSON 401/403). */
export async function getApiSuperAdminContext(): Promise<ApiResult<DealerApiContext>> {
  const ctx = await getApiDealerContext();
  if (!ctx.ok) return ctx;
  if (ctx.user.role !== "super_admin") {
    return apiForbidden();
  }
  return ctx;
}

/** Tenant owner/admin only (not inbox agents). */
export async function getApiTenantAdminContext(): Promise<ApiResult<DealerApiContext>> {
  const ctx = await getApiDealerContext();
  if (!ctx.ok) return ctx;
  if (ctx.user.role !== "dealer_admin" && ctx.user.role !== "super_admin") {
    return apiForbidden({ role: ctx.user.role });
  }
  return ctx;
}

/** Soft read for pages that should redirect themselves */
export async function getOptionalDealerContext(): Promise<{
  account: Account | null;
  profile: DealerProfile | null;
  user: SessionUser | null;
}> {
  const user = await getSessionUser();
  if (!user) return { account: null, profile: null, user: null };
  try {
    const account = await getCurrentAccount();
    const profile = account
      ? await sqlOne<DealerProfile>(`select * from dealer_profiles where account_id = $1`, [
          account.id,
        ])
      : null;
    return { account, profile, user };
  } catch {
    return { account: null, profile: null, user };
  }
}

export async function getAccountBySlug(slug: string) {
  await ensureSeeded();
  return sqlOne<Account & { business_name?: string }>(
    `select a.*, p.business_name
     from accounts a
     left join dealer_profiles p on p.account_id = a.id
     where a.slug = $1`,
    [slug],
  );
}

export async function requireLoggedInOrRedirect(nextPath: string) {
  const user = await getSessionUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(nextPath)}`);
  return user;
}
