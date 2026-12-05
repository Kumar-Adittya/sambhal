import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { applyProviderEvent } from "@/lib/communications/events";
import { webhookSecretMatches } from "@/lib/communications/meta-signature";
import { ensureSeeded } from "@/lib/db";

function mapMsg91Status(raw: string) {
  const s = raw.toLowerCase();
  if (["delivered", "delivrd", "success"].includes(s)) return "delivered";
  if (["failed", "undelivered", "rejected", "expired", "bounce"].includes(s)) return "failed";
  if (["sent", "submitted", "accepted"].includes(s)) return "accepted";
  return s || "unknown";
}

/**
 * Supports:
 * 1) Sambhal adapter JSON {event_id, message_id, status} with x-sambhal-webhook-secret
 * 2) Common MSG91 DLR fields (requestId / messageId / status) with the same shared secret
 *    (MSG91 does not publish a public HMAC scheme; shared secret / token is the supported auth)
 */
export async function POST(request: Request) {
  await ensureSeeded();
  const secretHeader =
    request.headers.get("x-sambhal-webhook-secret") ||
    request.headers.get("x-msg91-secret") ||
    request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ||
    null;
  if (!webhookSecretMatches(process.env.MSG91_WEBHOOK_SECRET, secretHeader)) {
    return NextResponse.json({ error: "invalid_signature" }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "invalid_json" }, { status: 400 });

  const messageId = String(
    body.message_id || body.messageId || body.requestId || body.request_id || "",
  );
  const statusRaw = String(body.status || body.deliveryStatus || body.desc || "");
  if (!messageId || !statusRaw) {
    return NextResponse.json(
      { error: "message_id and status required" },
      { status: 400 },
    );
  }
  const eventId = String(
    body.event_id ||
      body.eventId ||
      createHash("sha256")
        .update(`${messageId}:${statusRaw}:${String(body.date || body.timestamp || "")}`)
        .digest("hex"),
  );

  const result = await applyProviderEvent({
    provider: "msg91",
    externalEventId: eventId,
    providerMessageId: messageId,
    status: mapMsg91Status(statusRaw),
    payload: body,
  });
  return NextResponse.json(result);
}
