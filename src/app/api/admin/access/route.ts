import { NextResponse } from "next/server";
import { ensureSeeded } from "@/lib/db";
import { getApiSuperAdminContext } from "@/lib/session";
import {
  getAccountModuleAccess,
  listPortalModules,
  setAccountModuleAccess,
} from "@/lib/access/acl";
import { isKnownModule } from "@/lib/access/modules";

export async function GET(request: Request) {
  await ensureSeeded();
  const ctx = await getApiSuperAdminContext();
  if (!ctx.ok) return ctx.response;
  const accountId = new URL(request.url).searchParams.get("account_id");
  if (!accountId) {
    return NextResponse.json({ error: "account_id_required" }, { status: 400 });
  }
  const modules = await getAccountModuleAccess(accountId);
  return NextResponse.json({
    catalog: listPortalModules(),
    modules,
  });
}

export async function PUT(request: Request) {
  await ensureSeeded();
  const ctx = await getApiSuperAdminContext();
  if (!ctx.ok) return ctx.response;
  const body = (await request.json().catch(() => ({}))) as {
    account_id?: string;
    modules?: Record<string, boolean>;
  };
  const accountId = String(body.account_id || "");
  if (!accountId) {
    return NextResponse.json({ error: "account_id_required" }, { status: 400 });
  }
  const incoming = body.modules || {};
  const cleaned: Record<string, boolean> = {};
  for (const [key, value] of Object.entries(incoming)) {
    if (isKnownModule(key)) cleaned[key] = Boolean(value);
  }
  // Always keep Settings so dealers are not locked out of the portal.
  cleaned.settings = true;
  const modules = await setAccountModuleAccess({
    accountId,
    modules: { ...cleaned, settings: true },
    actorUserId: ctx.user.id,
  });
  return NextResponse.json({ ok: true, modules });
}
