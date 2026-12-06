import { NextResponse } from "next/server";
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { getVoiceProvider } from "@/lib/voice/provider";
import { processNormalizedWebhookEvents } from "@/lib/voice/engine";
import { decryptPortalCredentials } from "@/lib/integrations/portals/crypto";
import { exotelEnvCredentials } from "@/lib/voice/env";
import { recordWebhookCertificationFromProviderEvent } from "@/lib/voice/certification";

type Ctx = { params: Promise<{ provider: string }> };

/**
 * Resolve tenant from provider_call_id → voice_calls.account_id.
 * Never trust account_id from unverified webhook body alone.
 */
async function resolveAccountFromCall(providerId: string, providerCallId: string) {
  return sqlOne<{ account_id: string; id: string }>(
    `select account_id, id from voice_calls
     where provider_id = $1 and provider_call_id = $2
     limit 1`,
    [providerId, providerCallId],
  );
}

export async function POST(request: Request, context: Ctx) {
  await ensureSeeded();
  const { provider: providerParam } = await context.params;
  const providerId = providerParam.trim().toLowerCase();
  const provider = getVoiceProvider(providerId);

  const rawText = await request.text();
  let body: unknown = {};
  try {
    body = rawText ? JSON.parse(rawText) : {};
  } catch {
    // Exotel often posts form-encoded
    const params = new URLSearchParams(rawText);
    body = Object.fromEntries(params.entries());
  }

  const payload = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const hintCallId = String(
    payload.CallSid || payload.call_sid || payload.Sid || payload.provider_call_id || "",
  );

  let webhookSecret: string | undefined;
  let accountId: string | null = null;

  if (hintCallId) {
    const mapped = await resolveAccountFromCall(providerId, hintCallId);
    if (mapped) {
      accountId = mapped.account_id;
      const cred = await sqlOne<{ secret_encrypted: string | null }>(
        `select secret_encrypted from voice_provider_credentials
         where provider_id = $1 and (account_id = $2 or account_id is null)
         order by case when account_id = $2 then 0 else 1 end
         limit 1`,
        [providerId, accountId],
      );
      const secrets = cred?.secret_encrypted
        ? decryptPortalCredentials(cred.secret_encrypted)
        : null;
      webhookSecret = secrets?.webhookSecret;
    }
  }
  if (!webhookSecret && providerId === "exotel") {
    webhookSecret = exotelEnvCredentials().webhookSecret;
  }

  const headers = request.headers;
  const handled = await provider.handleWebhook(headers, body, webhookSecret);

  const providerEventId =
    handled.events[0]?.providerEventId ||
    (hintCallId ? `${hintCallId}_${Date.now()}` : null);

  await sql(
    `insert into voice_webhook_events
      (provider_id, provider_event_id, signature_valid, account_id, call_id, payload_sanitized, processed, error)
     values ($1,$2,$3,$4,$5,$6::jsonb,$7,$8)
     on conflict do nothing`,
    [
      providerId,
      providerEventId,
      handled.signatureValid,
      accountId,
      null,
      JSON.stringify({
        keys: Object.keys(payload).slice(0, 40),
        status: payload.Status || payload.status || null,
        call_sid: hintCallId || null,
      }),
      false,
      handled.error || null,
    ],
  ).catch(() => undefined);

  if (!handled.ok || !handled.signatureValid) {
    return NextResponse.json(
      { ok: false, error: handled.error || "invalid_signature" },
      { status: handled.signatureValid ? 400 : 401 },
    );
  }

  if (!accountId && handled.events[0]?.providerCallId) {
    const mapped = await resolveAccountFromCall(providerId, handled.events[0].providerCallId);
    accountId = mapped?.account_id || null;
  }

  // Phase 2: record signed Exotel webhook evidence from real provider traffic only.
  // May succeed signature-wise before call mapping (no PSTN in this phase).
  await recordWebhookCertificationFromProviderEvent({
    providerId,
    signatureValid: handled.signatureValid,
    providerEventId,
    mappedAccount: Boolean(accountId),
    error: accountId ? null : "unmapped_call",
  }).catch(() => undefined);

  if (!accountId) {
    return NextResponse.json({ ok: false, error: "unmapped_call" }, { status: 404 });
  }

  await processNormalizedWebhookEvents(accountId, providerId, handled.events);

  await sql(
    `update voice_webhook_events set processed = true, account_id = $2
     where provider_id = $1 and provider_event_id = $3`,
    [providerId, accountId, providerEventId],
  ).catch(() => undefined);

  return NextResponse.json({ ok: true, events: handled.events.length });
}
