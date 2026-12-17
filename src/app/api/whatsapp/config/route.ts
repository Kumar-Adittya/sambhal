import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { ensureSeeded } from "@/lib/db";
import { getApiDealerContext } from "@/lib/session";
import { requireFeature } from "@/lib/billing/feature-governance";
import {
  getWaCredentialPublicStatus,
  saveWaCloudConfig,
  sendLiveCertificationTemplate,
  subscribeWabaWebhookApps,
  testWaConnection,
  WaAssetOwnedElsewhereError,
} from "@/lib/whatsapp/cloud-api";
import { CredentialsKeyNotConfiguredError } from "@/lib/integrations/portals/crypto";

export async function GET() {
  await ensureSeeded();
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account } = _apiCtx;
  const gate = await requireFeature(account.id, "whatsapp_inbox");
  if (!gate.allowed) return NextResponse.json(gate, { status: 402 });
  const status = await getWaCredentialPublicStatus(account.id);
  const { getTemplatesSyncedAt } = await import("@/lib/whatsapp/templates");
  const { getDealerWhatsAppReadinessFlags } = await import(
    "@/lib/whatsapp/staging-readiness"
  );
  const { sqlOne } = await import("@/lib/db");
  const errRow = await sqlOne<{ last_wa_error: string | null }>(
    `select last_wa_error from account_wa where account_id=$1`,
    [account.id],
  );
  const readiness = await getDealerWhatsAppReadinessFlags(account.id);
  const { sanitizeWaDiagnostic } = await import("@/lib/whatsapp/sanitize-diagnostics");
  return NextResponse.json({
    whatsapp: {
      ...status,
      templates_synced_at: await getTemplatesSyncedAt(account.id),
      last_wa_error: sanitizeWaDiagnostic(errRow?.last_wa_error),
      configuration_ready: readiness.configuration_ready,
      connection_verified: readiness.connection_verified,
      live_certified: readiness.live_certified,
      certification_state: readiness.certification_state,
      // live_ready maps to Connection Verified (not Live Certified)
      live_ready: readiness.live_ready,
      staging_certification: readiness.staging_certification,
      readiness_blockers: readiness.blockers,
    },
  });
}

export async function POST(request: Request) {
  await ensureSeeded();
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account } = _apiCtx;
  const gate = await requireFeature(account.id, "whatsapp_inbox");
  if (!gate.allowed) return NextResponse.json(gate, { status: 402 });
  const body = (await request.json()) as Record<string, unknown>;

  if (body.action === "test") {
    const result = await testWaConnection(account.id);
    revalidatePath("/portal/settings");
    revalidatePath("/portal/whatsapp");
    return NextResponse.json(result);
  }

  if (body.action === "subscribe_webhooks") {
    const result = await subscribeWabaWebhookApps(account.id);
    revalidatePath("/portal/whatsapp");
    return NextResponse.json(result);
  }

  // Operator cleanup: remove synthetic webhook probes (wamid.TEST_*) so Live Certified
  // is never claimed from non-Meta traffic.
  if (body.action === "purge_synthetic_inbound") {
    const { sql, sqlOne } = await import("@/lib/db");
    const msgs = await sql<{ id: string; conversation_id: string }>(
      `select id, conversation_id from conversation_messages
       where account_id=$1 and provider_message_id like 'wamid.TEST_%'`,
      [account.id],
    );
    for (const row of msgs) {
      await sql(`delete from conversation_messages where id=$1 and account_id=$2`, [
        row.id,
        account.id,
      ]);
    }
    const convIds = [...new Set(msgs.map((m) => m.conversation_id))];
    let deletedConversations = 0;
    for (const convId of convIds) {
      const left = await sqlOne<{ n: number }>(
        `select count(*)::int as n from conversation_messages where conversation_id=$1`,
        [convId],
      );
      if ((left?.n || 0) === 0) {
        await sql(`delete from conversations where id=$1 and account_id=$2`, [
          convId,
          account.id,
        ]);
        deletedConversations += 1;
      }
    }
    // sanitizeMetaMessageId("wamid.TEST_…") → "wamid.TE…xxxx"
    const evidence = await sql<{ id: string }>(
      `delete from wa_certification_evidence
       where account_id=$1
         and event_type = 'inbound_message'
         and (
           provider_message_id_sanitized like 'wamid.TE%'
           or detail->>'synthetic_test' = 'true'
           or coalesce(detail->>'fixture','') = 'true'
         )
       returning id`,
      [account.id],
    );
    const { getDealerWhatsAppReadinessFlags } = await import(
      "@/lib/whatsapp/staging-readiness"
    );
    const readiness = await getDealerWhatsAppReadinessFlags(account.id);
    revalidatePath("/portal/whatsapp");
    revalidatePath("/portal/inbox");
    return NextResponse.json({
      ok: true,
      deleted_messages: msgs.length,
      deleted_conversations: deletedConversations,
      deleted_evidence: evidence.length,
      certification_state: readiness.certification_state,
      live_certified: readiness.live_certified,
      readiness_blockers: readiness.blockers,
    });
  }

  // Live cert path: register Cloud number if needed, send approved template, return readiness.
  if (body.action === "live_cert_send") {
    const to = String(body.to || body.to_wa_id || "").replace(/\D/g, "");
    if (to.length < 10) {
      return NextResponse.json({ ok: false, error: "to_required" }, { status: 400 });
    }
    const result = await sendLiveCertificationTemplate({
      accountId: account.id,
      toWaId: to,
      templateName: body.template_name != null ? String(body.template_name) : undefined,
      languageCode: body.template_language != null ? String(body.template_language) : undefined,
    });
    const { getDealerWhatsAppReadinessFlags } = await import(
      "@/lib/whatsapp/staging-readiness"
    );
    const readiness = await getDealerWhatsAppReadinessFlags(account.id);
    revalidatePath("/portal/whatsapp");
    revalidatePath("/portal/inbox");
    return NextResponse.json({
      ok: result.ok,
      subscribe: result.subscribe,
      register: result.register,
      send: result.send,
      to_wa_id: result.to_wa_id,
      template_name: result.template_name,
      language_code: result.language_code,
      certification_state: readiness.certification_state,
      connection_verified: readiness.connection_verified,
      live_certified: readiness.live_certified,
      readiness_blockers: readiness.blockers,
    });
  }

  // Per-tenant credentials only — blank fields keep existing encrypted values (no env overwrite).
  const accessToken =
    body.access_token != null && String(body.access_token).trim()
      ? String(body.access_token).trim()
      : undefined;
  let tokenExpiresAt: string | null | undefined =
    body.token_expires_at != null && String(body.token_expires_at).trim()
      ? String(body.token_expires_at)
      : body.token_expires_at === null || body.token_expires_at === ""
        ? null
        : undefined;
  // Temporary Meta tokens (~24h): default expiry when dealer pastes a new token without a date.
  if (accessToken && tokenExpiresAt === undefined) {
    tokenExpiresAt = new Date(Date.now() + 23 * 60 * 60 * 1000).toISOString();
  }

  let status: Awaited<ReturnType<typeof saveWaCloudConfig>>;
  try {
    status = await saveWaCloudConfig({
      accountId: account.id,
      accessToken,
      webhookVerifyToken:
        body.webhook_verify_token != null && String(body.webhook_verify_token).trim()
          ? String(body.webhook_verify_token).trim()
          : undefined,
      appSecret:
        body.app_secret != null && String(body.app_secret).trim()
          ? String(body.app_secret).trim()
          : undefined,
      phoneNumberId: body.phone_number_id != null ? String(body.phone_number_id) : undefined,
      wabaId: body.waba_id != null ? String(body.waba_id) : undefined,
      displayNumber: body.display_number != null ? String(body.display_number) : undefined,
      tokenExpiresAt,
      mode: body.mode === "live" ? "live" : body.mode === "demo" ? "demo" : undefined,
    });
  } catch (error) {
    if (error instanceof WaAssetOwnedElsewhereError) {
      return NextResponse.json(
        {
          error: "wa_asset_owned_by_other_account",
          field: error.field,
          detail: "This WhatsApp number or business account is already connected to another workspace.",
        },
        { status: 409 },
      );
    }
    if (error instanceof CredentialsKeyNotConfiguredError) {
      return NextResponse.json({ error: "credentials_key_not_configured" }, { status: 503 });
    }
    throw error;
  }

  // Auto connection test after save when live credentials present
  let testResult: Awaited<ReturnType<typeof testWaConnection>> | null = null;
  if (body.mode === "live" || accessToken) {
    testResult = await testWaConnection(account.id);
  }

  revalidatePath("/portal/settings");
  revalidatePath("/portal/whatsapp");
  return NextResponse.json({
    ok: true,
    whatsapp: status,
    connection_test: testResult,
    note: "Saved for this dealer only (encrypted). Token changes apply immediately — no redeploy. Sync templates after a successful connection test.",
  });
}
