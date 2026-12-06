import { NextResponse } from "next/server";
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { getApiDealerContext } from "@/lib/session";
import { encryptPortalCredentials } from "@/lib/integrations/portals/crypto";
import { assertCanUseCallCampaigns } from "@/lib/voice/campaigns";
import { getVoiceProvider, listVoiceProviders } from "@/lib/voice/provider";
import { voiceLiveAuthorized, voiceProviderMode } from "@/lib/voice/env";
import { upsertIvrFlow, listIvrFlows, validateIvrFlow, type IvrFlowDefinition } from "@/lib/voice/ivr";

export async function GET() {
  await ensureSeeded();
  const ctx = await getApiDealerContext();
  if (!ctx.ok) return ctx.response;
  const gate = await assertCanUseCallCampaigns(ctx.account.id);
  if (!gate.allowed) return NextResponse.json({ error: gate.reason }, { status: 403 });

  const providers = listVoiceProviders().map((p) => ({
    id: p.id,
    features: p.getSupportedFeatures(),
  }));
  const credentials = await sql<{
    id: string;
    provider_id: string;
    status: string;
    scope: string;
    public_config: Record<string, unknown>;
    updated_at: string;
  }>(
    `select id, provider_id, status, scope, public_config, updated_at
     from voice_provider_credentials
     where account_id = $1 or (account_id is null and scope = 'platform')
     order by updated_at desc`,
    [ctx.account.id],
  );
  const ivrFlows = await listIvrFlows(ctx.account.id);
  return NextResponse.json({
    mode: voiceProviderMode(),
    live_authorized: voiceLiveAuthorized(),
    providers,
    credentials: credentials.map((c) => ({
      ...c,
      has_secrets: true,
    })),
    ivr_flows: ivrFlows,
  });
}

export async function POST(request: Request) {
  await ensureSeeded();
  const ctx = await getApiDealerContext();
  if (!ctx.ok) return ctx.response;
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  const action = String(body.action || "");

  try {
    if (action === "save_credentials") {
      const providerId = String(body.provider_id || "");
      const provider = getVoiceProvider(providerId);
      if (provider.id !== providerId && providerId !== "mock") {
        return NextResponse.json({ error: "unknown_provider" }, { status: 400 });
      }
      const secrets = (body.secrets as Record<string, string>) || {};
      const publicConfig = (body.public_config as Record<string, unknown>) || {};
      // Never echo secrets back
      const encrypted =
        Object.keys(secrets).length > 0 ? encryptPortalCredentials(secrets) : null;
      const existing = await sqlOne<{ id: string }>(
        `select id from voice_provider_credentials
         where account_id = $1 and provider_id = $2`,
        [ctx.account.id, providerId],
      );
      if (existing) {
        await sql(
          `update voice_provider_credentials set
             public_config = $3::jsonb,
             secret_encrypted = coalesce($4, secret_encrypted),
             status = 'configured',
             updated_at = now()
           where id = $1 and account_id = $2`,
          [existing.id, ctx.account.id, JSON.stringify(publicConfig), encrypted],
        );
      } else {
        await sql(
          `insert into voice_provider_credentials
            (account_id, provider_id, scope, status, public_config, secret_encrypted)
           values ($1,$2,'tenant','configured',$3::jsonb,$4)`,
          [ctx.account.id, providerId, JSON.stringify(publicConfig), encrypted],
        );
      }
      return NextResponse.json({ ok: true });
    }

    if (action === "save_ivr") {
      const definition = body.definition as IvrFlowDefinition;
      const flow = await upsertIvrFlow(ctx.account.id, {
        id: body.id ? String(body.id) : undefined,
        name: String(body.name || "IVR flow"),
        definition,
        providerId: body.provider_id ? String(body.provider_id) : "mock",
      });
      return NextResponse.json({ flow });
    }

    if (action === "validate_ivr") {
      const result = validateIvrFlow(
        body.definition as IvrFlowDefinition,
        body.provider_id ? String(body.provider_id) : "mock",
      );
      return NextResponse.json(result);
    }

    return NextResponse.json({ error: "unknown_action" }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "error" },
      { status: 400 },
    );
  }
}
