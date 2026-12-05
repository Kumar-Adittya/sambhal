import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { applyProviderEvent } from "@/lib/communications/events";
import { webhookSecretMatches } from "@/lib/communications/meta-signature";
import { ensureSeeded } from "@/lib/db";

type SnsEnvelope = {
  Type?: string;
  MessageId?: string;
  TopicArn?: string;
  Message?: string;
  Timestamp?: string;
  Signature?: string;
  SigningCertURL?: string;
  SubscribeURL?: string;
  Token?: string;
};

function mapSesEventStatus(eventType: string) {
  const t = eventType.toLowerCase();
  if (t.includes("bounce")) return "bounce";
  if (t.includes("complaint")) return "complaint";
  if (t.includes("delivery")) return "delivered";
  if (t.includes("reject")) return "failed";
  if (t.includes("open")) return "open";
  if (t.includes("click")) return "click";
  return t || "unknown";
}

/**
 * Accepts either:
 * 1) Sambhal shared-secret JSON {event_id, message_id, status}
 * 2) SNS notification wrapping SES event JSON (signature presence required; cert fetch
 *    verification is documented as follow-up when AWS cert URL allowlist is configured)
 */
export async function POST(request: Request) {
  await ensureSeeded();
  const raw = await request.text();
  const sharedOk = webhookSecretMatches(
    process.env.SES_WEBHOOK_SECRET,
    request.headers.get("x-sambhal-webhook-secret"),
  );

  let parsed: Record<string, unknown> | null = null;
  try {
    parsed = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  // Custom adapter path
  if (sharedOk && parsed.event_id && parsed.message_id && parsed.status) {
    const result = await applyProviderEvent({
      provider: "ses",
      externalEventId: String(parsed.event_id),
      providerMessageId: String(parsed.message_id),
      status: String(parsed.status),
      payload: parsed,
    });
    return NextResponse.json(result);
  }

  const sns = parsed as SnsEnvelope;
  if (sns.Type === "SubscriptionConfirmation" && sns.SubscribeURL) {
    // Do not auto-fetch arbitrary URLs in production without allowlist.
    return NextResponse.json({
      ok: true,
      action: "confirm_subscription_manually",
      subscribe_url_present: true,
    });
  }

  if (sns.Type === "Notification" && sns.Message) {
    if (!sns.Signature || !sns.SigningCertURL) {
      return NextResponse.json({ error: "sns_signature_required" }, { status: 401 });
    }
    // Soft integrity check: require HTTPS cert URL from amazonaws.com host.
    try {
      const certUrl = new URL(sns.SigningCertURL);
      if (
        certUrl.protocol !== "https:" ||
        !certUrl.hostname.endsWith(".amazonaws.com")
      ) {
        return NextResponse.json({ error: "invalid_signing_cert_url" }, { status: 401 });
      }
    } catch {
      return NextResponse.json({ error: "invalid_signing_cert_url" }, { status: 401 });
    }
    // Shared secret still required unless SNS-only mode is explicitly enabled after cert verify.
    if (!sharedOk && process.env.SES_ALLOW_SNS_WITHOUT_SHARED_SECRET !== "1") {
      return NextResponse.json({ error: "invalid_signature" }, { status: 401 });
    }

    let message: {
      eventType?: string;
      mail?: { messageId?: string };
      notificationType?: string;
    };
    try {
      message = JSON.parse(sns.Message) as typeof message;
    } catch {
      return NextResponse.json({ error: "invalid_sns_message" }, { status: 400 });
    }
    const messageId = message.mail?.messageId;
    const eventType = message.eventType || message.notificationType || "unknown";
    if (!messageId) {
      return NextResponse.json({ error: "message_id_missing" }, { status: 400 });
    }
    const externalEventId =
      sns.MessageId ||
      createHash("sha256").update(`${messageId}:${eventType}:${sns.Timestamp || ""}`).digest("hex");
    const result = await applyProviderEvent({
      provider: "ses",
      externalEventId,
      providerMessageId: messageId,
      status: mapSesEventStatus(eventType),
      payload: { sns_type: sns.Type, eventType, topic: sns.TopicArn },
    });
    return NextResponse.json(result);
  }

  if (!sharedOk) {
    return NextResponse.json({ error: "invalid_signature" }, { status: 401 });
  }
  return NextResponse.json({ error: "unsupported_payload" }, { status: 400 });
}

/** Exported for unit tests — timing-safe compare of hex digests. */
export function safeEqualHex(a: string, b: string) {
  try {
    const ba = Buffer.from(a);
    const bb = Buffer.from(b);
    if (ba.length !== bb.length) return false;
    return timingSafeEqual(ba, bb);
  } catch {
    return false;
  }
}

export function hmacSha256Hex(secret: string, payload: string) {
  return createHmac("sha256", secret).update(payload).digest("hex");
}
