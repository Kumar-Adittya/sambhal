import { NextResponse } from "next/server";
import { ensureSeeded, sqlOne } from "@/lib/db";
import { getApiTenantAdminContext } from "@/lib/session";
import {
  getAccountModuleAccess,
  getEffectiveModuleAccess,
  getUserModuleAccess,
  listPortalModules,
  setUserModuleAccess,
} from "@/lib/access/acl";
import { isKnownModule } from "@/lib/access/modules";

export async function GET(request: Request) {
  await ensureSeeded();
  const ctx = await getApiTenantAdminContext();
  if (!ctx.ok) return ctx.response;
  const { account } = ctx;
  const userId = new URL(request.url).searchParams.get("user_id");
  if (!userId) {
    return NextResponse.json({ error: "user_id_required" }, { status: 400 });
  }
  const member = await sqlOne<{ id: string; role: string; name: string }>(
    `select id, role, name from portal_users where account_id=$1 and id=$2`,
    [account.id, userId],
  );
  if (!member || member.role !== "agent") {
    return NextResponse.json({ error: "agent_not_found" }, { status: 404 });
  }
  const [ceiling, userModules, effective] = await Promise.all([
    getAccountModuleAccess(account.id),
    getUserModuleAccess(userId),
    getEffectiveModuleAccess({ accountId: account.id, userId, role: "agent" }),
  ]);
  return NextResponse.json({
    catalog: listPortalModules(),
    ceiling,
    modules: userModules,
    effective,
    agent: member,
  });
}

export async function PUT(request: Request) {
  await ensureSeeded();
  const ctx = await getApiTenantAdminContext();
  if (!ctx.ok) return ctx.response;
  const { account, user } = ctx;
  const body = (await request.json().catch(() => ({}))) as {
    user_id?: string;
    modules?: Record<string, boolean>;
  };
  const userId = String(body.user_id || "");
  if (!userId) {
    return NextResponse.json({ error: "user_id_required" }, { status: 400 });
  }
  const incoming = body.modules || {};
  const cleaned: Record<string, boolean> = {};
  for (const [key, value] of Object.entries(incoming)) {
    if (isKnownModule(key)) cleaned[key] = Boolean(value);
  }
  try {
    const effective = await setUserModuleAccess({
      accountId: account.id,
      userId,
      modules: cleaned,
      actorUserId: user.id,
    });
    return NextResponse.json({ ok: true, effective });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "update_failed";
    const status = msg === "user_not_found" ? 404 : msg === "only_agents" ? 400 : 500;
    return NextResponse.json({ error: msg }, { status });
  }
}
