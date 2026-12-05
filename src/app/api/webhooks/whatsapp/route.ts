import { NextResponse } from "next/server";
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import {
  getWaCredentialsServerOnly,
  normalizeWaId,
  verifyMetaWebhookChallenge,
} from "@/lib/whatsapp/cloud-api";
import { applyProviderEvent } from "@/lib/communications/events";
import { verifyMetaWebhookSignature } from "@/lib/communications/meta-signature";
import { maybeAutoBotReply, upsertLeadFromWhatsApp } from "@/lib/whatsapp/inbound";

export const runtime = "nodejs";

/**
 * Meta WhatsApp Cloud API webhook.
 * GET: verification challenge
 * POST: inbound messages + delivery status updates
 */
export async function GET(request: Request) {
  await ensureSeeded();
  const url = new URL(request.url);
  const mode = url.searchParams.get("hub.mode");
  const token = url.searchParams.get("hub.verify_token");
  const challenge = url.searchParams.get("hub.challenge");

  // Resolve expected token from any account that configured webhook verify token.
  // Prefer exact match against decrypted server-side secrets.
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
      return new NextResponse(verified, {
        status: 200,
        headers: { "Content-Type": "text/plain" },
      });
    }
  }

  // Env fallback for single-tenant deploy
  const envToken = process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN?.trim();
  const verifiedEnv = verifyMetaWebhookChallenge({
    mode,
    verifyToken: token,
    challenge,
    expectedToken: envToken || null,
  });
  if (verifiedEnv) {
    return new NextResponse(verifiedEnv, {
      status: 200,
      headers: { "Content-Type": "text/plain" },
    });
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

async function resolveAccountByPhoneNumberId(phoneNumberId: string | undefined) {
  if (!phoneNumberId) return null;
  const row = await sqlOne<{ account_id: string }>(
    `select account_id from account_wa where phone_number_id=$1`,
    [phoneNumberId],
  );
  if (row) return row.account_id;
  const cred = await sqlOne<{ account_id: string }>(
    `select account_id from wa_credentials where phone_number_id=$1`,
    [phoneNumberId],
  );
  return cred?.account_id ?? null;
}

export async function POST(request: Request) {
  await ensureSeeded();
  const raw = await request.text();
  const appSecret = process.env.WHATSAPP_APP_SECRET?.trim();
  const requireSignature =
    process.env.NODE_ENV === "production" ||
    process.env.VERCEL_ENV === "production" ||
    process.env.COMMUNICATIONS_PROVIDER_MODE === "live" ||
    process.env.WHATSAPP_REQUIRE_SIGNATURE === "1";
  if (requireSignature && !appSecret) {
    return NextResponse.json({ error: "webhook_secret_not_configured" }, { status: 401 });
  }
  if (appSecret) {
    const valid = verifyMetaWebhookSignature(
      raw,
      request.headers.get("x-hub-signature-256"),
      appSecret,
    );
    if (!valid) return NextResponse.json({ error: "invalid_signature" }, { status: 401 });
  } else if (process.env.WHATSAPP_REQUIRE_SIGNATURE === "1") {
    return NextResponse.json({ error: "webhook_secret_not_configured" }, { status: 401 });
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

  for (const entry of body.entry || []) {
    for (const change of entry.changes || []) {
      const value = change.value;
      if (!value) continue;
      const accountId = await resolveAccountByPhoneNumberId(value.metadata?.phone_number_id);
      if (!accountId) {
        // Acknowledge to Meta but do not invent a tenant match
        continue;
      }

      // Delivery status updates — only real Meta statuses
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
        await sql(
          `update conversation_messages set
             delivery_status=$3,
             error_message=$4
           where account_id=$1 and provider_message_id=$2`,
          [
            accountId,
            st.id,
            mapped,
            st.errors?.[0]?.message || null,
          ],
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
      }

      const contactName = value.contacts?.[0]?.profile?.name || null;

      for (const msg of value.messages || []) {
        const from = (msg.from || "").replace(/\D/g, "");
        if (!from) continue;

        // Opt-out keyword
        const textBody = msg.text?.body?.trim() || "";
        const waKey = normalizeWaId(from);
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
               unread_count, last_message_at)
             values ($1,$2,$3,'bot','BOT_ACTIVE','open',1,now())
             returning id, lead_id`,
            [accountId, waKey, contactName],
          );
        } else {
          await sql(
            `update conversations set
               unread_count = unread_count + 1,
               last_message_at = now(),
               customer_name = coalesce($3, customer_name),
               status = case
                 when control_mode='HUMAN_TAKEOVER' then 'human'
                 when status in ('resolved','closed') then 'bot'
                 else status
               end,
               control_mode = coalesce(control_mode, 'BOT_ACTIVE'),
               inbox_status = case when inbox_status in ('resolved') then 'open' else coalesce(inbox_status,'open') end
             where account_id=$1 and id=$2`,
            [accountId, conv.id, contactName],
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

        // Idempotent on provider message id
        if (msg.id) {
          const exists = await sqlOne(
            `select id from conversation_messages
             where account_id=$1 and provider_message_id=$2`,
            [accountId, msg.id],
          );
          if (exists) continue;
        }

        if (conv?.id) {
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

          // Journey 3+4: inbound WhatsApp → CRM lead + bot auto-reply when allowed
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
                toWaId: waKey,
                forceDemo: account.is_demo,
              });
            }
          }
        }
      }
    }
  }

  return NextResponse.json({ ok: true });
}
