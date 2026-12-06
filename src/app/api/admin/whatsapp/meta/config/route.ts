import { NextResponse } from "next/server";
import { ensureSeeded } from "@/lib/db";
import { getApiSuperAdminContext } from "@/lib/session";
import {
  getPlatformMetaPublicConfig,
  PlatformMetaSchemaError,
  savePlatformMetaConfig,
} from "@/lib/whatsapp/platform-meta";
import { getWhatsAppPlatformEnvDiagnostics } from "@/lib/whatsapp/staging-readiness";

export const dynamic = "force-dynamic";

/** Super-admin Meta platform config (secrets masked). */
export async function GET() {
  await ensureSeeded();
  const gate = await getApiSuperAdminContext();
  if (!gate.ok) return gate.response;
  const config = await getPlatformMetaPublicConfig();
  const diagnostics = await getWhatsAppPlatformEnvDiagnostics();
  return NextResponse.json({
    ok: true,
    config,
    diagnostics: {
      configuration_ready: diagnostics.configuration_ready,
      platform_live_ready: diagnostics.platform_live_ready,
      blockers: diagnostics.blockers,
      checks: diagnostics.checks,
      sources: diagnostics.sources,
      precedence_policy: diagnostics.precedence_policy,
      db_access: diagnostics.db_access,
      readiness: diagnostics.readiness,
    },
  });
}

/** Save platform Meta config. Blank secret fields leave existing secrets unchanged. */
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

  const strOrUndef = (v: unknown) =>
    v === undefined ? undefined : v === null ? null : String(v);

  const perms = body.required_permissions;
  try {
    const config = await savePlatformMetaConfig({
      actorUserId: gate.user.id,
      meta_app_id: strOrUndef(body.meta_app_id),
      embedded_signup_config_id: strOrUndef(body.embedded_signup_config_id),
      graph_api_version: strOrUndef(body.graph_api_version),
      oauth_redirect_url: strOrUndef(body.oauth_redirect_url),
      webhook_callback_path: strOrUndef(body.webhook_callback_path),
      required_permissions: Array.isArray(perms)
        ? perms.map((p) => String(p))
        : perms === undefined
          ? undefined
          : null,
      meta_app_secret: strOrUndef(body.meta_app_secret),
      whatsapp_app_secret: strOrUndef(body.whatsapp_app_secret),
      webhook_verify_token: strOrUndef(body.webhook_verify_token),
    });
    return NextResponse.json({ ok: true, config });
  } catch (error) {
    if (error instanceof PlatformMetaSchemaError) {
      return NextResponse.json(
        { error: error.code, message: error.message },
        { status: 503 },
      );
    }
    throw error;
  }
}
