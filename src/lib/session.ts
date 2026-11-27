import { cookies } from "next/headers";
import { ensureSeeded, sqlOne } from "./db";
import type { Account, DealerProfile } from "./types";

export const DEMO_ACCOUNT_COOKIE = "sambhal_account_slug";

export async function getCurrentAccount() {
  await ensureSeeded();
  const jar = await cookies();
  const slug = jar.get(DEMO_ACCOUNT_COOKIE)?.value || "aura-estates";
  const account = await sqlOne<Account>(
    `select id, slug, product_name, status, owner_email, is_demo from accounts where slug = $1`,
    [slug],
  );
  if (!account) {
    return sqlOne<Account>(
      `select id, slug, product_name, status, owner_email, is_demo from accounts where slug = 'aura-estates'`,
    );
  }
  return account;
}

export async function getDealerContext() {
  const account = await getCurrentAccount();
  if (!account) throw new Error("No demo account available");
  const profile = await sqlOne<DealerProfile>(
    `select * from dealer_profiles where account_id = $1`,
    [account.id],
  );
  return { account, profile };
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
