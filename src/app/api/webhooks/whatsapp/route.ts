import { NextResponse } from "next/server";
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import {
  getWaCredentialsServerOnly,
  hasWhatsAppWebhookAppSecretConfigured,
  normalizeWaId,
  shouldForceWhatsAppDemo,
  verifyMetaWebhookChallenge,
  verifyWhatsAppWebhookSignatureMultiTenant,
} from "@/lib/whatsapp/cloud-api";
import { applyProviderEvent } from "@/lib/communications/events";
import { maybeAutoBotReply, upsertLeadFromWhatsApp } from "@/lib/whatsapp/inbound";
import { logInfo, logWarn } from "@/lib/observability/logger";

export const runtime = "nodejs";

const INBOX_DELIVERY_RANK: Record<string, number> = {
  pending: 0,
  queued: 0,
  demo_simulated: 0,
  sent: 1,
  delivered: 2,
  read: 3,
  failed: 4,
};

/**
 * Meta WhatsApp Cloud API webhook.
 * GET: verification challenge (platform token first, then per-tenant compat)
 * POST: inbound messages + delivery status updates
 */
export async function GET(request: Request) {
  await ensureSeeded();
  const url = new URL(request.url);
  const mode = url.searchParams.get("hub.mode");
  const token = url.searchParams.get("hub.verify_token");
  const challenge = url.searchParams.get("hub.challenge");

  // Platform Meta app verify token (preferred for shared callback URL)
  const { getPlatformMetaRuntimeConfig } = await import("@/lib/whatsapp/platform-meta");
  const platformCfg = await getPlatformMetaRuntimeConfig();
  const envToken = platformCfg.webhook_verify_token;
  const verifiedEnv = verifyMetaWebhookChallenge({
    mode,
    verifyToken: token,
    challenge,
    expectedToken: envToken || null,
  });
  if (verifiedEnv) {
    try {
      const { recordCertificationEvidence } = await import(
        "@/lib/whatsapp/certification-evidence"
      );
      await recordCertificationEvidence({
        accountId: null,
        eventType: "webhook_verify",
        source: "meta_webhook",
        status: "ok",
        claimLive: true,
        detail: { scope: "platform_verify_token" },
        recordedBy: "webhook_get",
      });
    } catch {
      /* evidence must not break challenge */
    }
    return new NextResponse(verifiedEnv, {
      status: 200,
      headers: { "Content-Type": "text/plain" },
    });
  }

  // Compat: per-tenant verify tokens (own-app tenants). Only used when no platform
  // verify token is configured, so unauthenticated GETs cannot force a decrypt of
  // every tenant's token once the shared platform app is set up.
  if (envToken) {
    return NextResponse.json({ error: "verification_failed" }, { status: 403 });
  }
  const accounts = await sql<{ account_id: string }>(
    `select account_id from wa_credentials where webhook_verify_token_encrypted is not null`,
  );

  for (const row of accounts) {
    const creds = await getWaCredentialsServerOnly(row.account_id);
    const verified = verifyMetaWebhookChallenge({
      mode,
      verifyToken: token,
      challenge,
      expectedToken: creds?.webhook_verify_token || null,
    });
    if (verified) {
      try {
        const { recordCertificationEvidence } = await import(
          "@/lib/whatsapp/certification-evidence"
        );
        await recordCertificationEvidence({
          accountId: row.account_id,
          eventType: "webhook_verify",
          source: "meta_webhook",
          status: "ok",
          claimLive: true,
          detail: { scope: "tenant_verify_token" },
          recordedBy: "webhook_get",
        });
      } catch {
        /* evidence must not break challenge */
      }
      return new NextResponse(verified, {
        status: 200,
        headers: { "Content-Type": "text/plain" },
      });
    }
  }

  return NextResponse.json({ error: "verification_failed" }, { status: 403 });
}

type WaWebhookPayload = {
  object?: string;
  entry?: {
    id?: string;
    changes?: {
      value?: {
        metadata?: { phone_number_id?: string; display_phone_number?: string };
        contacts?: { profile?: { name?: string }; wa_id?: string }[];
        messages?: {
          from?: string;
          id?: string;
          timestamp?: string;
          type?: string;
          text?: { body?: string };
          image?: { id?: string; caption?: string; mime_type?: string };
          document?: { id?: string; filename?: string; mime_type?: string; caption?: string };
        }[];
        statuses?: {
          id?: string;
          status?: string;
          timestamp?: string;
          recipient_id?: string;
          errors?: { message?: string }[];
        }[];
      };
    }[];
  }[];
};

async function resolveInboundTenant(input: {
  phoneNumberId?: string;
  wabaId?: string;
}) {
  const { resolveInboundWaRoute } = await import("@/lib/whatsapp/gateway");
  return resolveInboundWaRoute({
    phoneNumberId: input.phoneNumberId,
    wabaId: input.wabaId,
  });
}

async function applyMonotonicInboxStatus(
  accountId: string,
  providerMessageId: string,
  nextStatus: string,
  errorMessage: string | null,
) {
  const current = await sqlOne<{ delivery_status: string | null }>(
    `select delivery_status from conversation_messages
     where account_id=$1 and provider_message_id=$2`,
    [accountId, providerMessageId],
  );
  if (!current) return;
  const curRank = INBOX_DELIVERY_RANK[current.delivery_status || ""] ?? -1;
  const nextRank = INBOX_DELIVERY_RANK[nextStatus] ?? -1;
  // Allow failed to overwrite any non-failed; otherwise only advance rank
  if (nextStatus !== "failed" && nextRank <= curRank) return;
  await sql(
    `update conversation_messages set
       delivery_status=$3,
       error_message=$4
     where account_id=$1 and provider_message_id=$2`,
    [accountId, providerMessageId, nextStatus, errorMessage],
  );
}

export async function POST(request: Request) {
  await ensureSeeded();
  const raw = await request.text();
  const requireSignature =
    process.env.NODE_ENV === "production" ||
    process.env.VERCEL_ENV === "production" ||
    process.env.COMMUNICATIONS_PROVIDER_MODE === "live" ||
    process.env.WHATSAPP_REQUIRE_SIGNATURE === "1";
  const hasSecret = await hasWhatsAppWebhookAppSecretConfigured();
  if (requireSignature && !hasSecret) {
    logWarn("wa.webhook_secret_missing", {});
    return NextResponse.json({ error: "webhook_secret_not_configured" }, { status: 401 });
  }
  if (hasSecret) {
    const valid = await verifyWhatsAppWebhookSignatureMultiTenant(
      raw,
      request.headers.get("x-hub-signature-256"),
    );
    if (!valid) {
      logWarn("wa.webhook_invalid_signature", {
        has_signature_header: Boolean(request.headers.get("x-hub-signature-256")),
        body_bytes: raw.length,
      });
      return NextResponse.json({ error: "invalid_signature" }, { status: 401 });
    }
  }
  let body: WaWebhookPayload;
  try {
    body = JSON.parse(raw) as WaWebhookPayload;
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  if (body.object !== "whatsapp_business_account") {
    return NextResponse.json({ ok: true, ignored: true });
  }

  const {
    beginWebhookEvent,
    buildProviderEventId,
    completeWebhookEvent,
    hashWebhookPayload,
  } = await import("@/lib/whatsapp/webhook-events");
  const payloadHash = hashWebhookPayload(raw);
  let processingError: string | null = null;

  for (const entry of body.entry || []) {
    for (const change of entry.changes || []) {
      const value = change.value;
      if (!value) continue;
      const route = await resolveInboundTenant({
        phoneNumberId: value.metadata?.phone_number_id,
        wabaId: entry.id,
      });
      if (!route) {
        logWarn("wa.webhook_unmapped_tenant", {
          phone_number_id: value.metadata?.phone_number_id || null,
          waba_id: entry.id || null,
        });
        // Persist unmapped events for visibility (no tenant attribution).
        try {
          const unmappedId = buildProviderEventId({
            phoneNumberId: value.metadata?.phone_number_id,
            wabaId: entry.id,
            messageId: value.messages?.[0]?.id,
            statusId: value.statuses?.[0]?.id,
            status: value.statuses?.[0]?.status,
            timestamp: value.statuses?.[0]?.timestamp || value.messages?.[0]?.timestamp,
          });
          const ledger = await beginWebhookEvent({
            accountId: null,
            phoneNumberId: value.metadata?.phone_number_id || null,
            wabaId: entry.id || null,
            providerEventId: unmappedId ? `unmapped:${unmappedId}` : null,
            payloadHash,
            detail: { reason: "unmapped_tenant" },
          });
          if (ledger && !ledger.duplicate) {
            await completeWebhookEvent({
              id: ledger.id,
              status: "ignored",
              lastError: "unmapped_tenant",
            });
          }
        } catch (e) {
          processingError =
            e instanceof Error ? e.message.slice(0, 200) : "unmapped_ledger_failed";
        }
        continue;
      }

      const accountId = route.accountId;
      const connectionId = route.connectionId;
      const phoneNumberId = route.phoneNumberId || value.metadata?.phone_number_id || null;

      for (const st of value.statuses || []) {
        if (!st.id || !st.status) continue;
        const mapped =
          st.status === "sent" ||
          st.status === "delivered" ||
          st.status === "read" ||
          st.status === "failed"
            ? st.status
            : null;
        if (!mapped) continue;

        const providerEventId = buildProviderEventId({
          statusId: st.id,
          status: mapped,
          timestamp: st.timestamp,
          phoneNumberId,
          wabaId: entry.id,
        });
        let ledger: Awaited<ReturnType<typeof beginWebhookEvent>> = null;
        try {
          ledger = await beginWebhookEvent({
            accountId,
            connectionId,
            phoneNumberId,
            wabaId: entry.id || null,
            providerEventId,
            payloadHash,
            detail: { kind: "status", status: mapped },
          });
        } catch (e) {
          processingError =
            e instanceof Error ? e.message.slice(0, 200) : "ledger_begin_failed";
          continue;
        }
        if (ledger?.duplicate) continue;

        try {
          await applyMonotonicInboxStatus(
            accountId,
            st.id,
            mapped,
            st.errors?.[0]?.message || null,
          );
          await applyProviderEvent({
            provider: "meta_whatsapp",
            externalEventId: `${st.id}:${mapped}:${st.timestamp || "0"}`,
            providerMessageId: st.id,
            status: mapped,
            accountId,
            payload: {
              errors: st.errors || [],
            },
          });
          try {
            const { recordCertificationEvidence } = await import(
              "@/lib/whatsapp/certification-evidence"
            );
            await recordCertificationEvidence({
              accountId,
              wabaId: entry.id,
              phoneNumberId: value.metadata?.phone_number_id,
              eventType: "delivery_status",
              source: "meta_webhook",
              status: mapped,
              providerMessageId: st.id,
              claimLive: true,
              occurredAt: st.timestamp
                ? new Date(Number(st.timestamp) * 1000).toISOString()
                : undefined,
              detail: {
                recipient_id: st.recipient_id || null,
                error: st.errors?.[0]?.message || null,
                connection_id: connectionId,
              },
              recordedBy: "webhook_post",
            });
          } catch {
            /* evidence must not break webhook */
          }
          if (ledger) {
            await completeWebhookEvent({ id: ledger.id, status: "processed" });
          }
          logInfo("wa.status", {
            account_id: accountId,
            provider_message_id: st.id,
            status: mapped,
            connection_id: connectionId,
          });
        } catch (e) {
          const err = e instanceof Error ? e.message.slice(0, 200) : "status_process_failed";
          processingError = err;
          if (ledger) {
            await completeWebhookEvent({
              id: ledger.id,
              status: "error",
              lastError: err,
            }).catch(() => undefined);
          }
        }
      }

      const contactName = value.contacts?.[0]?.profile?.name || null;

      for (const msg of value.messages || []) {
        const from = (msg.from || "").replace(/\D/g, "");
        if (!from) continue;

        const textBody = msg.text?.body?.trim() || "";
        const waKey = normalizeWaId(from);
        const providerEventId = buildProviderEventId({
          messageId: msg.id,
          phoneNumberId,
          wabaId: entry.id,
          timestamp: msg.timestamp,
        });
        let ledger: Awaited<ReturnType<typeof beginWebhookEvent>> = null;
        try {
          ledger = await beginWebhookEvent({
            accountId,
            connectionId,
            phoneNumberId,
            wabaId: entry.id || null,
            providerEventId,
            payloadHash,
            detail: { kind: "inbound", type: msg.type || "text" },
          });
        } catch (e) {
          processingError =
            e instanceof Error ? e.message.slice(0, 200) : "ledger_begin_failed";
          continue;
        }
        if (ledger?.duplicate) continue;

        try {
          if (/^(stop|unsubscribe|opt[-\s]?out)$/i.test(textBody)) {
            await sql(
              `insert into wa_opt_outs (account_id, wa_id, reason)
               values ($1,$2,'keyword')
               on conflict (account_id, wa_id) do nothing`,
              [accountId, waKey],
            );
          }

          let conv = await sqlOne<{ id: string; lead_id: string | null }>(
            `select id, lead_id from conversations where account_id=$1 and wa_id=$2`,
            [accountId, waKey],
          );
          if (!conv) {
            conv = await sqlOne<{ id: string; lead_id: string | null }>(
              `insert into conversations
                (account_id, wa_id, customer_name, status, control_mode, inbox_status,
                 unread_count, last_message_at, wa_connection_id, wa_phone_number_id)
               values ($1,$2,$3,'bot','BOT_ACTIVE','open',1,now(),$4::uuid,$5)
               returning id, lead_id`,
              [accountId, waKey, contactName, connectionId, phoneNumberId],
            );
          } else {
            await sql(
              `update conversations set
                 unread_count = unread_count + 1,
                 last_message_at = now(),
                 customer_name = coalesce($3, customer_name),
                 wa_connection_id = coalesce($4::uuid, wa_connection_id),
                 wa_phone_number_id = coalesce($5, wa_phone_number_id),
                 status = case
                   when control_mode='HUMAN_TAKEOVER' then 'human'
                   when status in ('resolved','closed') then 'bot'
                   else status
                 end,
                 control_mode = coalesce(control_mode, 'BOT_ACTIVE'),
                 inbox_status = case when inbox_status in ('resolved') then 'open' else coalesce(inbox_status,'open') end
               where account_id=$1 and id=$2`,
              [accountId, conv.id, contactName, connectionId, phoneNumberId],
            );
          }

          let bodyText = textBody;
          let attachmentUrl: string | null = null;
          let attachmentType: string | null = null;
          if (msg.type === "image" && msg.image) {
            bodyText = msg.image.caption || "[image]";
            attachmentType = msg.image.mime_type || "image";
            attachmentUrl = msg.image.id ? `wamid:${msg.image.id}` : null;
          } else if (msg.type === "document" && msg.document) {
            bodyText = msg.document.caption || msg.document.filename || "[document]";
            attachmentType = msg.document.mime_type || "document";
            attachmentUrl = msg.document.id ? `wamid:${msg.document.id}` : null;
          }

          if (msg.id) {
            const exists = await sqlOne(
              `select id from conversation_messages
               where account_id=$1 and provider_message_id=$2`,
              [accountId, msg.id],
            );
            if (exists) {
              if (ledger) {
                await completeWebhookEvent({ id: ledger.id, status: "ignored", lastError: "dup_message" });
              }
              continue;
            }
          }

          if (conv?.id) {
            try {
              await sql(
                `insert into conversation_messages
                  (conversation_id, account_id, direction, body, is_automated,
                   delivery_status, provider_message_id, attachment_url, attachment_type)
                 values ($1,$2,'inbound',$3,false,'delivered',$4,$5,$6)`,
                [
                  conv.id,
                  accountId,
                  bodyText || `[${msg.type || "message"}]`,
                  msg.id || null,
                  attachmentUrl,
                  attachmentType,
                ],
              );
            } catch (error) {
              const code =
                error && typeof error === "object" && "code" in error
                  ? String((error as { code?: string }).code)
                  : "";
              if (code === "23505") {
                logInfo("wa.inbound_dedup", {
                  account_id: accountId,
                  provider_message_id: msg.id || null,
                });
                if (ledger) {
                  await completeWebhookEvent({
                    id: ledger.id,
                    status: "ignored",
                    lastError: "dup_message",
                  });
                }
                continue;
              }
              throw error;
            }

            logInfo("wa.inbound", {
              account_id: accountId,
              conversation_id: conv.id,
              provider_message_id: msg.id || null,
              type: msg.type || "text",
              connection_id: connectionId,
            });

            try {
              const { recordCertificationEvidence } = await import(
                "@/lib/whatsapp/certification-evidence"
              );
              const isSyntheticTest = /^wamid\.TEST_/i.test(String(msg.id || ""));
              await recordCertificationEvidence({
                accountId,
                wabaId: entry.id,
                phoneNumberId: value.metadata?.phone_number_id,
                eventType: "inbound_message",
                source: "meta_webhook",
                status: "received",
                providerMessageId: msg.id || null,
                claimLive: !isSyntheticTest,
                fixture: isSyntheticTest,
                occurredAt: msg.timestamp
                  ? new Date(Number(msg.timestamp) * 1000).toISOString()
                  : undefined,
                detail: {
                  message_type: msg.type || "text",
                  from: from,
                  synthetic_test: isSyntheticTest || undefined,
                  connection_id: connectionId,
                },
                recordedBy: "webhook_post",
              });
            } catch {
              /* evidence must not break webhook */
            }

            const lead = await upsertLeadFromWhatsApp({
              accountId,
              waId: waKey,
              customerName: contactName,
              message: bodyText || null,
              conversationId: conv.id,
            });

            if (textBody && !/^(stop|unsubscribe|opt[-\s]?out)$/i.test(textBody)) {
              const account = await sqlOne<{ slug: string; is_demo: boolean }>(
                `select slug, is_demo from accounts where id=$1`,
                [accountId],
              );
              if (account) {
                await maybeAutoBotReply({
                  accountId,
                  accountSlug: account.slug,
                  conversationId: conv.id,
                  leadId: lead?.id || conv.lead_id,
                  customerText: textBody,
                  toWaId: from || waKey,
                  forceDemo: await shouldForceWhatsAppDemo(accountId, account.is_demo),
                  connectionId,
                  phoneNumberId,
                });
              }
            }
          }

          if (ledger) {
            await completeWebhookEvent({ id: ledger.id, status: "processed" });
          }
        } catch (e) {
          const err = e instanceof Error ? e.message.slice(0, 200) : "inbound_process_failed";
          processingError = err;
          if (ledger) {
            await completeWebhookEvent({
              id: ledger.id,
              status: "error",
              lastError: err,
            }).catch(() => undefined);
          }
        }
      }
    }
  }

  // Never claim success when ledger persistence or downstream processing failed.
  if (processingError) {
    return NextResponse.json(
      { ok: false, error: "webhook_processing_failed" },
      { status: 500 },
    );
  }

  return NextResponse.json({ ok: true });
}
