import { NextResponse } from "next/server";
import { ensureSeeded } from "@/lib/db";
import { getApiDealerContext } from "@/lib/session";
import { mediaErrorResponse } from "@/lib/storage/media-api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Private file access (property documents, campaign attachments, brochures…).
 * Logged-in user of the same tenant only; redirects to a 5-minute signed URL.
 * ?inline=1 opens in the browser instead of downloading; ?format=json returns the URL.
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  await ensureSeeded();
  const ctx = await getApiDealerContext();
  if (!ctx.ok) return ctx.response;
  const { id } = await params;
  const url = new URL(request.url);
  try {
    const svc = await import("@/lib/storage/media-service");
    const signed = await svc.getSignedDownloadUrl(ctx.account.id, id, {
      inline: url.searchParams.get("inline") === "1",
    });
    if (url.searchParams.get("format") === "json") return NextResponse.json(signed);
    const target = signed.url.startsWith("/") ? new URL(signed.url, url.origin) : signed.url;
    const res = NextResponse.redirect(target, 302);
    res.headers.set("Cache-Control", "private, no-store");
    return res;
  } catch (error) {
    return mediaErrorResponse(error);
  }
}
