import { NextResponse } from "next/server";
import { ensureSeeded } from "@/lib/db";
import { getApiDealerContext } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Storage usage and estimated monthly cost, by tenant and module.
 * Dealers see their own account; super admins can pass ?all=1 for every tenant.
 */
export async function GET(request: Request) {
  await ensureSeeded();
  const ctx = await getApiDealerContext();
  if (!ctx.ok) return ctx.response;
  const all = new URL(request.url).searchParams.get("all") === "1" && ctx.user.role === "super_admin";
  const { storageUsage } = await import("@/lib/storage/media-service");
  return NextResponse.json(await storageUsage(all ? undefined : ctx.account.id));
}
