import { NextResponse } from "next/server";
import { ensureSeeded } from "@/lib/db";
import { getApiSuperAdminContext } from "@/lib/session";
import {
  getPlatformMetaOpsStatus,
  savePlatformMetaOpsStatus,
  type OpsAccessVerification,
  type OpsAppReview,
  type OpsBusinessVerification,
} from "@/lib/whatsapp/platform-meta";

export const dynamic = "force-dynamic";

const BUSINESS = new Set([
  "BUSINESS_VERIFICATION_PENDING",
  "BUSINESS_VERIFIED",
]);
const APP_REVIEW = new Set(["APP_REVIEW_PENDING", "APP_REVIEW_COMPLETE"]);
const ACCESS = new Set([
  "ACCESS_VERIFICATION_PENDING",
  "ACCESS_VERIFICATION_COMPLETE",
]);

/** Ops-asserted Meta approval statuses (not Meta API proof). */
export async function GET() {
  await ensureSeeded();
  const gate = await getApiSuperAdminContext();
  if (!gate.ok) return gate.response;
  const status = await getPlatformMetaOpsStatus();
  return NextResponse.json({
    ok: true,
    status,
    disclaimer: "Asserted by ops — not Meta API proof.",
  });
}

export async function PATCH(req: Request) {
  await ensureSeeded();
  const gate = await getApiSuperAdminContext();
  if (!gate.ok) return gate.response;

  let body: Record<string, unknown> = {};
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  if (
    body.business_verification !== undefined &&
    !BUSINESS.has(String(body.business_verification))
  ) {
    return NextResponse.json({ error: "invalid_business_verification" }, { status: 400 });
  }
  if (body.app_review !== undefined && !APP_REVIEW.has(String(body.app_review))) {
    return NextResponse.json({ error: "invalid_app_review" }, { status: 400 });
  }
  if (
    body.access_verification !== undefined &&
    !ACCESS.has(String(body.access_verification))
  ) {
    return NextResponse.json({ error: "invalid_access_verification" }, { status: 400 });
  }

  const status = await savePlatformMetaOpsStatus({
    actorUserId: gate.user.id,
    business_verification: body.business_verification as
      | OpsBusinessVerification
      | undefined,
    app_review: body.app_review as OpsAppReview | undefined,
    access_verification: body.access_verification as OpsAccessVerification | undefined,
    tech_provider_ready:
      body.tech_provider_ready === undefined
        ? undefined
        : Boolean(body.tech_provider_ready),
    production_enabled:
      body.production_enabled === undefined
        ? undefined
        : Boolean(body.production_enabled),
    note: body.note === undefined ? undefined : body.note === null ? null : String(body.note),
  });

  return NextResponse.json({
    ok: true,
    status,
    disclaimer: "Asserted by ops — not Meta API proof.",
  });
}
