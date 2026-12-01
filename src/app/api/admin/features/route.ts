import { NextResponse } from "next/server";
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { getDealerContext } from "@/lib/session";
import {
  GOVERNED_FEATURES,
  getEffectiveFeatures,
  listFeatureAccessHistory,
  setAccountFeatureOverride,
} from "@/lib/billing/feature-governance";
import { TENANT_FEATURE_KEYS } from "@/lib/billing/tenant-entitlements";
import { listSubscriptionAudit } from "@/lib/billing/audit";

async function requireSuperAdmin() {
  const ctx = await getDealerContext();
  if (ctx.user.role !== "super_admin" && ctx.account.slug !== "sambhal-admin") {
    throw new Error("forbidden");
  }
  return ctx;
}

export async function GET(request: Request) {
  await ensureSeeded();
  try {
    await requireSuperAdmin();
  } catch {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  const { enforceRateLimit } = await import("@/lib/security/enforce-rate-limit");
  const limited = enforceRateLimit(request, "admin_api", "features");
  if (limited) return limited;

  const url = new URL(request.url);
  const accountId = url.searchParams.get("account_id");

  if (accountId) {
    const [features, history, account, audit] = await Promise.all([
      getEffectiveFeatures(accountId),
      listFeatureAccessHistory(accountId),
      sqlOne(
        `select id, slug, product_name, status, subscription_plan, subscription_status, is_demo
         from accounts where id=$1`,
        [accountId],
      ),
      listSubscriptionAudit(accountId, 50),
    ]);
    return NextResponse.json({
      account,
      features,
      history,
      audit,
      governed_keys: GOVERNED_FEATURES,
      tenant_feature_keys: TENANT_FEATURE_KEYS,
    });
  }

  const tenants = await sql(
    `select a.id, a.slug, a.product_name, a.status, a.subscription_plan, a.subscription_status, a.is_demo,
            (select count(*)::int from listings l where l.account_id=a.id) as properties,
            (select count(*)::int from leads l where l.account_id=a.id) as enquiries,
            (select count(*)::int from brands b where b.account_id=a.id) as brands
     from accounts a
     where a.slug <> 'sambhal-admin'
     order by a.created_at desc
     limit 200`,
  );

  const kpis = await sqlOne<{
    total_dealers: number;
    active_dealers: number;
    total_properties: number;
    total_enquiries: number;
    total_site_visits: number;
    active_subscriptions: number;
    open_requests: number;
  }>(
    `select
      (select count(*)::int from accounts where slug <> 'sambhal-admin') as total_dealers,
      (select count(*)::int from accounts where status='active' and slug <> 'sambhal-admin') as active_dealers,
      (select count(*)::int from listings) as total_properties,
      (select count(*)::int from leads) as total_enquiries,
      (select count(*)::int from visits) as total_site_visits,
      (select count(*)::int from subscriptions where status in ('active','trialing')) as active_subscriptions,
      (select count(*)::int from subscription_requests where status in ('pending','under_review')) as open_requests`,
  );

  return NextResponse.json({ tenants, kpis, governed_keys: GOVERNED_FEATURES });
}

export async function POST(request: Request) {
  await ensureSeeded();
  let actor;
  try {
    actor = await requireSuperAdmin();
  } catch {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  const { enforceRateLimit } = await import("@/lib/security/enforce-rate-limit");
  const limited = enforceRateLimit(request, "admin_api", "features-write");
  if (limited) return limited;

  const body = (await request.json()) as Record<string, unknown>;
  if (!body.account_id || !body.feature_key) {
    return NextResponse.json({ error: "account_id and feature_key required" }, { status: 400 });
  }

  const mode = body.mode
    ? (String(body.mode) as "inherit" | "enabled" | "disabled" | "limit")
    : body.reset
      ? "inherit"
      : undefined;

  await setAccountFeatureOverride({
    accountId: String(body.account_id),
    featureKey: String(body.feature_key),
    enabled: typeof body.enabled === "boolean" ? body.enabled : null,
    limitValue: body.limit_value != null ? Number(body.limit_value) : null,
    expiresAt: body.expires_at ? String(body.expires_at) : null,
    reason: body.reason ? String(body.reason) : undefined,
    actorUserId: actor.user.id,
    reset: Boolean(body.reset) || mode === "inherit",
    mode,
  });

  const features = await getEffectiveFeatures(String(body.account_id));
  return NextResponse.json({ ok: true, features });
}
