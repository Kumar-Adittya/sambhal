import { createHmac, timingSafeEqual } from "node:crypto";
import type { VoiceProvider, VoiceCredentials } from "@/lib/voice/provider";
import type { NormalizedCallEvent, VoiceCallStatus } from "@/lib/voice/types";
import { voiceProviderMode } from "@/lib/voice/env";

/**
 * Exotel adapter.
 * Live HTTP calls require configured credentials and VOICE_PROVIDER_MODE=live
 * with VOICE_LIVE_AUTHORIZED=true (enforced by assertVoiceDialAllowed upstream).
 * Without credentials this adapter refuses live dials and does not invent success.
 *
 * API shapes follow Exotel public Call API conventions (sid/token basic auth,
 * Connect / Calls/connect). Confirm against current Exotel docs before go-live.
 */

function hasCreds(creds: VoiceCredentials) {
  return Boolean(creds.apiKey?.trim() && creds.apiToken?.trim() && creds.sid?.trim());
}

function baseUrl(creds: VoiceCredentials) {
  const sub = (creds.subdomain || "api").trim();
  return `https://${sub}.exotel.com/v1/Accounts/${creds.sid}`;
}

function authHeader(creds: VoiceCredentials) {
  const token = Buffer.from(`${creds.apiKey}:${creds.apiToken}`).toString("base64");
  return `Basic ${token}`;
}

function mapExotelStatus(raw: string): VoiceCallStatus {
  const s = raw.toLowerCase();
  if (s === "queued") return "QUEUED";
  if (s === "ringing") return "RINGING";
  if (s === "in-progress" || s === "answered") return "ANSWERED";
  if (s === "busy") return "BUSY";
  if (s === "no-answer" || s === "no_answer") return "NO_ANSWER";
  if (s === "failed" || s === "canceled" || s === "cancelled") return "FAILED";
  if (s === "completed") return "COMPLETED";
  return "INITIATED";
}

async function exotelPost(
  creds: VoiceCredentials,
  path: string,
  body: URLSearchParams,
): Promise<{ ok: boolean; json?: Record<string, unknown>; error?: string; status?: number }> {
  if (!hasCreds(creds)) {
    return { ok: false, error: "Exotel credentials not configured (apiKey, apiToken, sid)." };
  }
  if (voiceProviderMode() !== "live") {
    return {
      ok: false,
      error:
        "Exotel live HTTP disabled while VOICE_PROVIDER_MODE is not live. Use mock provider for sandbox dials.",
    };
  }
  try {
    const res = await fetch(`${baseUrl(creds)}${path}`, {
      method: "POST",
      headers: {
        Authorization: authHeader(creds),
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body,
    });
    const text = await res.text();
    let json: Record<string, unknown> = {};
    try {
      json = text ? (JSON.parse(text) as Record<string, unknown>) : {};
    } catch {
      json = { raw: text };
    }
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        error: `Exotel HTTP ${res.status}`,
        json,
      };
    }
    return { ok: true, json, status: res.status };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "exotel_network_error" };
  }
}

function verifySignature(headers: Headers, body: unknown, secret?: string): boolean {
  if (!secret?.trim()) return false;
  const sig = headers.get("x-exotel-signature") || headers.get("x-voice-signature") || "";
  if (!sig) return false;
  const payload = typeof body === "string" ? body : JSON.stringify(body ?? {});
  const expected = createHmac("sha256", secret).update(payload).digest("hex");
  try {
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length) return false;
    return timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export const exotelVoiceProvider: VoiceProvider = {
  id: "exotel",

  async validateCredentials(creds) {
    if (!hasCreds(creds)) {
      return { ok: false, error: "Missing apiKey, apiToken, or sid" };
    }
    if (voiceProviderMode() !== "live") {
      return { ok: true };
    }
    const res = await fetch(`${baseUrl(creds)}.json`, {
      headers: { Authorization: authHeader(creds) },
    }).catch((err: Error) => ({ ok: false as const, status: 0, error: err.message }));
    if (!("ok" in res) || !res.ok) {
      return { ok: false, error: "Exotel credential validation failed" };
    }
    return { ok: true };
  },

  async getAccountBalance(creds) {
    if (!hasCreds(creds)) return { ok: false, error: "not_configured" };
    if (voiceProviderMode() !== "live") {
      return { ok: false, error: "Balance available only in live mode with Exotel API" };
    }
    return { ok: false, error: "Exotel balance endpoint not verified in this environment" };
  },

  async initiateCall(creds, input) {
    if (!hasCreds(creds)) {
      return {
        ok: false,
        simulated: false,
        status: "blocked",
        provider: "exotel",
        error: "Exotel credentials required",
        permanent: true,
      };
    }
    const params = new URLSearchParams();
    params.set("From", input.from || creds.callerId || "");
    params.set("To", input.to);
    if (creds.callerId || input.from) {
      params.set("CallerId", input.from || creds.callerId || "");
    }
    if (input.audioUrl) params.set("Url", input.audioUrl);
    const res = await exotelPost(creds, "/Calls/connect.json", params);
    if (!res.ok) {
      return {
        ok: false,
        simulated: false,
        status: "failed",
        provider: "exotel",
        error: res.error,
        permanent: res.status === 401 || res.status === 403,
      };
    }
    const call = (res.json?.Call || res.json) as Record<string, unknown> | undefined;
    const sid = call?.Sid ? String(call.Sid) : undefined;
    if (!sid) {
      return {
        ok: false,
        simulated: false,
        status: "failed",
        provider: "exotel",
        error: "Exotel response missing Call Sid",
      };
    }
    return {
      ok: true,
      simulated: false,
      status: "accepted",
      provider: "exotel",
      providerCallId: sid,
    };
  },

  async initiateClickToCall(creds, input) {
    if (!hasCreds(creds)) {
      return {
        ok: false,
        simulated: false,
        status: "blocked",
        provider: "exotel",
        error: "Exotel credentials required for click-to-call",
        permanent: true,
      };
    }
    const params = new URLSearchParams();
    params.set("From", input.agentNumber);
    params.set("To", input.customerNumber);
    params.set("CallerId", input.callerId || creds.callerId || input.agentNumber);
    const res = await exotelPost(creds, "/Calls/connect.json", params);
    if (!res.ok) {
      return {
        ok: false,
        simulated: false,
        status: "failed",
        provider: "exotel",
        error: res.error,
      };
    }
    const call = (res.json?.Call || res.json) as Record<string, unknown> | undefined;
    const sid = call?.Sid ? String(call.Sid) : undefined;
    if (!sid) {
      return {
        ok: false,
        simulated: false,
        status: "failed",
        provider: "exotel",
        error: "Exotel response missing Call Sid",
      };
    }
    return {
      ok: true,
      simulated: false,
      status: "accepted",
      provider: "exotel",
      providerCallId: sid,
    };
  },

  async getCallStatus(creds, providerCallId) {
    if (!hasCreds(creds) || voiceProviderMode() !== "live") {
      return { ok: false, error: "live_exotel_required" };
    }
    try {
      const res = await fetch(`${baseUrl(creds)}/Calls/${providerCallId}.json`, {
        headers: { Authorization: authHeader(creds) },
      });
      if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
      const json = (await res.json()) as { Call?: { Status?: string } };
      return { ok: true, status: json.Call?.Status || "unknown" };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : "network_error" };
    }
  },

  async terminateCall() {
    return { ok: false, error: "Exotel call terminate not enabled in this adapter revision" };
  },

  async getRecording() {
    return { ok: false, error: "Recording retrieval requires verified Exotel account + URL" };
  },

  async handleWebhook(headers, body, webhookSecret) {
    const signatureValid = webhookSecret
      ? verifySignature(headers, body, webhookSecret)
      : voiceProviderMode() !== "live";
    if (webhookSecret && !signatureValid) {
      return { ok: false, events: [], error: "invalid_signature", signatureValid: false };
    }
    const payload = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
    const providerCallId = String(
      payload.CallSid || payload.CallSid || payload.call_sid || payload.Sid || "",
    );
    if (!providerCallId) {
      return { ok: false, events: [], error: "missing_call_sid", signatureValid };
    }
    const status = mapExotelStatus(String(payload.Status || payload.DialCallStatus || "completed"));
    const event: NormalizedCallEvent = {
      providerCallId,
      providerEventId: String(
        payload.EventId || `${providerCallId}_${status}_${payload.DateUpdated || Date.now()}`,
      ),
      status,
      durationSeconds: Number(payload.ConversationDuration || payload.Duration || 0) || 0,
      recordingUrl: payload.RecordingUrl ? String(payload.RecordingUrl) : undefined,
      rawType: String(payload.Status || "status"),
    };
    return { ok: true, events: [event], signatureValid };
  },

  async getUsage() {
    return { ok: false, error: "Exotel usage export not wired; use voice_usage_records" };
  },

  getSupportedFeatures() {
    return {
      click_to_call: true,
      outbound_auto: true,
      ivr: true,
      recording: true,
      tts: false,
      dtmf: true,
      transfer: true,
    };
  },
};
