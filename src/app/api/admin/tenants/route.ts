import { NextResponse } from "next/server";
import { createTenantByAdmin } from "@/lib/billing/registration";
import { getApiSuperAdminContext } from "@/lib/session";
import { logError, logInfo } from "@/lib/observability/logger";

export const dynamic = "force-dynamic";

/** Super-admin: provision a new dealer tenant + owner login. */
export async function POST(request: Request) {
  const ctx = await getApiSuperAdminContext();
  if (!ctx.ok) return ctx.response;

  let body: {
    email?: string;
    password?: string;
    agencyName?: string;
    ownerName?: string;
    mobile?: string;
    slug?: string;
    isDemo?: boolean;
    activate?: boolean;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const result = await createTenantByAdmin({
    email: body.email || "",
    password: body.password || "",
    agencyName: body.agencyName || "",
    ownerName: body.ownerName || "",
    mobile: body.mobile || "",
    slug: body.slug,
    isDemo: Boolean(body.isDemo),
    activate: body.activate !== false,
  });

  if (!result.ok) {
    const status =
      result.error === "email_taken" || result.error === "slug_taken" ? 409 : 400;
    return NextResponse.json({ error: result.error }, { status });
  }

  logInfo("admin.tenant_created", {
    account_id: result.account_id,
    slug: result.slug,
    by: ctx.user.id,
  });

  return NextResponse.json({
    ok: true,
    account_id: result.account_id,
    slug: result.slug,
    user_id: result.user_id,
    email: (body.email || "").trim().toLowerCase(),
  });
}

export async function GET() {
  try {
    const ctx = await getApiSuperAdminContext();
    if (!ctx.ok) return ctx.response;
    return NextResponse.json({ ok: true, message: "POST to create a tenant" });
  } catch (error) {
    logError("admin.tenants_get", {
      error: error instanceof Error ? error.message : "unknown",
    });
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
}
