import { NextResponse } from "next/server";
import { ensureSeeded } from "@/lib/db";
import {
  getTenantObject,
  resolveStorageDriver,
  verifyAppProxySignature,
} from "@/lib/storage/object-store";
import { getApiDealerContext } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Signed app-proxy download for local object storage (and fallback when S3 presign unused).
 * Requires valid HMAC + tenant session matching account_id.
 */
export async function GET(request: Request) {
  await ensureSeeded();
  const url = new URL(request.url);
  const accountId = url.searchParams.get("account_id")?.trim() || "";
  const key = url.searchParams.get("key")?.trim() || "";
  const exp = Number(url.searchParams.get("exp") || 0);
  const sig = url.searchParams.get("sig")?.trim() || "";

  if (!accountId || !key || !sig) {
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  }
  if (!verifyAppProxySignature({ accountId, key, exp, sig })) {
    return NextResponse.json({ error: "invalid_or_expired_signature" }, { status: 403 });
  }

  const gate = await getApiDealerContext();
  if (!gate.ok) return gate.response;
  if (gate.user.role !== "super_admin" && gate.account.id !== accountId) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const driver = resolveStorageDriver() === "s3" ? "s3" : "local";
  try {
    const buffer = await getTenantObject({ accountId, key, driver });
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": "application/octet-stream",
        "Cache-Control": "private, no-store",
      },
    });
  } catch {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
}
