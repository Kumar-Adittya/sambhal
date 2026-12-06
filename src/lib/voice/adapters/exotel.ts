import { createHmac, timingSafeEqual } from "node:crypto";
import type { VoiceProvider, VoiceCredentials } from "@/lib/voice/provider";
import { assertProviderHttpAllowed, assertRealPstnDialAllowed } from "@/lib/voice/gates";
import type { NormalizedCallEvent, VoiceCallStatus } from "@/lib/voice/types";
import { voiceProviderMode } from "@/lib/voice/env";

/**
 * Exotel adapter — staging/sandbox HTTP allowed in VOICE_PROVIDER_MODE=sandbox.
 * Real PSTN dials require VOICE_STAGING_CALL_AUTHORIZED (sandbox) or
 * VOICE_LIVE_AUTHORIZED (live). Never fabricates success without HTTP.
 */

export function hasExotelCreds(creds: VoiceCredentials) {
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

export function mapExotelStatus(raw: string): VoiceCallStatus {
  const s = raw.toLowerCase().replace(/_/g, "-");
  if (s === "queued") return "QUEUED";
  if (s === "ringing") return "RINGING";
  if (s === "in-progress" || s === "answered" || s === "inprogress") return "ANSWERED";
  if (s === "busy") return "BUSY";
  if (s === "no-answer" || s === "noanswer") return "NO_ANSWER";
  if (s === "failed" || s === "canceled" || s === "cancelled") return "FAILED";
  if (s === "completed") return "COMPLETED";
  if (s === "initiated" || s === "from-leg-initiated") return "INITIATED";
  return "INITIATED";
}

export function verifyExotelSignature(
  headers: Headers,
  body: unknown,
  secret?: string,
): boolean {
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

export async function probeExotelAccount(creds: VoiceCredentials): Promise<{
  ok: boolean;
  httpStatus?: number;
  error?: string;
  accountPresent: boolean;
  classification: "success" | "auth_failure" | "network_failure" | "provider_error" | "config_blocked" | "missing_credentials";
}> {
  if (!hasExotelCreds(creds)) {
    return {
      ok: false,
      error: "missing_credentials",
      accountPresent: false,
      classification: "missing_credentials",
    };
  }
  const httpGate = assertProviderHttpAllowed();
  if (!httpGate.allowed) {
    return {
      ok: false,
      error: httpGate.reason,
      accountPresent: false,
      classification: "config_blocked",
    };
  }
  const res = await exotelRequest(creds, "GET", ".json");
  if (!res.ok) {
    const classification =
      res.status === 401 || res.status === 403
        ? "auth_failure"
        : !res.status
          ? "network_failure"
          : "provider_error";
    return {
      ok: false,
      httpStatus: res.status,
      error: res.error,
      accountPresent: false,
      classification,
    };
  }
  const account = (res.json?.Account || res.json) as Record<string, unknown> | undefined;
  return {
    ok: true,
    httpStatus: res.status ?? 200,
    accountPresent: Boolean(account && (account.Sid || account.sid || res.json)),
    classification: "success",
  };
}

async function exotelRequest(
  creds: VoiceCredentials,
  method: "GET" | "POST",
  path: string,
  body?: URLSearchParams,
): Promise<{ ok: boolean; json?: Record<string, unknown>; error?: string; status?: number }> {
  if (!hasExotelCreds(creds)) {
    return { ok: false, error: "Exotel credentials not configured (apiKey, apiToken, sid)." };
  }
  const httpGate = assertProviderHttpAllowed();
  if (!httpGate.allowed) {
    return { ok: false, error: httpGate.reason };
  }
  try {
    const res = await fetch(`${baseUrl(creds)}${path}`, {
      method,
      headers: {
        Authorization: authHeader(creds),
        ...(method === "POST"
          ? { "Content-Type": "application/x-www-form-urlencoded" }
          : {}),
      },
      body: method === "POST" ? body : undefined,
    });
    const text = await res.text();
    let json: Record<string, unknown> = {};
    try {
      json = text ? (JSON.parse(text) as Record<string, unknown>) : {};
    } catch {
      json = { raw: text.slice(0, 200) };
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

function parseCallSid(json?: Record<string, unknown>): string | undefined {
  const call = (json?.Call || json) as Record<string, unknown> | undefined;
  if (call?.Sid) return String(call.Sid);
  if (json?.Sid) return String(json.Sid);
  return undefined;
}

export const exotelVoiceProvider: VoiceProvider = {
  id: "exotel",

  async validateCredentials(creds) {
    if (!hasExotelCreds(creds)) {
      return { ok: false, error: "Missing apiKey, apiToken, or sid" };
    }
    const httpGate = assertProviderHttpAllowed();
    if (!httpGate.allowed) {
      // Credential shape OK; connectivity deferred until sandbox/live HTTP enabled
      return { ok: true };
    }
    const res = await exotelRequest(creds, "GET", ".json");
    if (!res.ok) {
      return { ok: false, error: res.error || "Exotel credential validation failed" };
    }
    return { ok: true };
  },

  async getAccountBalance(creds) {
    if (!hasExotelCreds(creds)) return { ok: false, error: "not_configured" };
    const httpGate = assertProviderHttpAllowed();
    if (!httpGate.allowed) return { ok: false, error: httpGate.reason };
    // Account payload may include balance fields depending on Exotel plan; do not invent.
    const res = await exotelRequest(creds, "GET", ".json");
    if (!res.ok) return { ok: false, error: res.error };
    const account = (res.json?.Account || res.json) as Record<string, unknown> | undefined;
    const raw = account?.Balance ?? account?.balance;
    if (raw === undefined || raw === null) {
      return { ok: false, error: "Exotel account response did not include Balance" };
    }
    const balance = Number(raw);
    if (!Number.isFinite(balance)) {
      return { ok: false, error: "Exotel Balance not numeric" };
    }
    return { ok: true, balance };
  },

  async initiateCall(creds, input) {
    if (!hasExotelCreds(creds)) {
      return {
        ok: false,
        simulated: false,
        status: "blocked",
        provider: "exotel",
        error: "Exotel credentials required",
        permanent: true,
      };
    }
    const pstn = assertRealPstnDialAllowed();
    if (!pstn.allowed) {
      return {
        ok: false,
        simulated: false,
        status: "blocked",
        provider: "exotel",
        error: pstn.reason,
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
    const res = await exotelRequest(creds, "POST", "/Calls/connect.json", params);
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
    const sid = parseCallSid(res.json);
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
    if (!hasExotelCreds(creds)) {
      return {
        ok: false,
        simulated: false,
        status: "blocked",
        provider: "exotel",
        error: "Exotel credentials required for click-to-call",
        permanent: true,
      };
    }
    const pstn = assertRealPstnDialAllowed();
    if (!pstn.allowed) {
      return {
        ok: false,
        simulated: false,
        status: "blocked",
        provider: "exotel",
        error: pstn.reason,
        permanent: true,
      };
    }
    const params = new URLSearchParams();
    params.set("From", input.agentNumber);
    params.set("To", input.customerNumber);
    params.set("CallerId", input.callerId || creds.callerId || input.agentNumber);
    const res = await exotelRequest(creds, "POST", "/Calls/connect.json", params);
    if (!res.ok) {
      return {
        ok: false,
        simulated: false,
        status: "failed",
        provider: "exotel",
        error: res.error,
      };
    }
    const sid = parseCallSid(res.json);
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
    if (!hasExotelCreds(creds)) return { ok: false, error: "not_configured" };
    const httpGate = assertProviderHttpAllowed();
    if (!httpGate.allowed) return { ok: false, error: httpGate.reason };
    const res = await exotelRequest(creds, "GET", `/Calls/${encodeURIComponent(providerCallId)}.json`);
    if (!res.ok) return { ok: false, error: res.error };
    const call = (res.json?.Call || res.json) as { Status?: string } | undefined;
    return { ok: true, status: call?.Status || "unknown" };
  },

  async terminateCall() {
    return { ok: false, error: "Exotel call terminate not enabled in this adapter revision" };
  },

  async getRecording(creds, providerCallId) {
    if (!hasExotelCreds(creds)) return { ok: false, error: "not_configured" };
    const httpGate = assertProviderHttpAllowed();
    if (!httpGate.allowed) return { ok: false, error: httpGate.reason };
    const res = await exotelRequest(creds, "GET", `/Calls/${encodeURIComponent(providerCallId)}.json`);
    if (!res.ok) return { ok: false, error: res.error };
    const call = (res.json?.Call || res.json) as Record<string, unknown> | undefined;
    const url = call?.RecordingUrl ? String(call.RecordingUrl) : undefined;
    if (!url) return { ok: false, error: "No RecordingUrl on Exotel call resource" };
    return { ok: true, url };
  },

  async handleWebhook(headers, body, webhookSecret) {
    const mode = voiceProviderMode();
    // Staging/live with a configured secret must validate. Mock may omit secret.
    let signatureValid = true;
    if (webhookSecret?.trim()) {
      signatureValid = verifyExotelSignature(headers, body, webhookSecret);
      if (!signatureValid) {
        return { ok: false, events: [], error: "invalid_signature", signatureValid: false };
      }
    } else if (mode === "live" || mode === "sandbox") {
      // Fail closed when operator expected signed webhooks in non-mock modes.
      return {
        ok: false,
        events: [],
        error: "webhook_secret_required",
        signatureValid: false,
      };
    }

    // Timestamp / replay protection when provider supplies a timestamp header.
    const tsHeader =
      headers.get("x-exotel-timestamp") ||
      headers.get("x-webhook-timestamp") ||
      headers.get("x-request-timestamp");
    if (tsHeader && (mode === "sandbox" || mode === "live")) {
      const ts = Number(tsHeader);
      const ms = ts > 1e12 ? ts : ts * 1000;
      if (!Number.isFinite(ms)) {
        return { ok: false, events: [], error: "invalid_timestamp", signatureValid };
      }
      const skew = Math.abs(Date.now() - ms);
      const maxSkewMs = 5 * 60 * 1000;
      if (skew > maxSkewMs) {
        return { ok: false, events: [], error: "timestamp_replay_rejected", signatureValid };
      }
    }

    const payload = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
    const providerCallId = String(
      payload.CallSid || payload.call_sid || payload.Sid || "",
    );
    if (!providerCallId) {
      return { ok: false, events: [], error: "missing_call_sid", signatureValid };
    }
    const status = mapExotelStatus(String(payload.Status || payload.DialCallStatus || "completed"));
    const event: NormalizedCallEvent = {
      providerCallId,
      providerEventId: String(
        payload.EventId ||
          payload.event_id ||
          `${providerCallId}_${status}_${payload.DateUpdated || payload.date_updated || "na"}`,
      ),
      status,
      durationSeconds: Number(payload.ConversationDuration || payload.Duration || 0) || 0,
      connectedSeconds: Number(payload.ConversationDuration || payload.TalkTime || 0) || undefined,
      recordingUrl: payload.RecordingUrl ? String(payload.RecordingUrl) : undefined,
      rawType: String(payload.Status || payload.EventType || "status"),
      occurredAt: tsHeader || undefined,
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
