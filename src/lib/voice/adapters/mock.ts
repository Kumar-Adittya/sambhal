import { createHash } from "node:crypto";
import type { VoiceProvider } from "@/lib/voice/provider";
import type { NormalizedCallEvent, VoiceCallStatus } from "@/lib/voice/types";

function mockId(prefix: string, key: string) {
  const hash = createHash("sha256").update(key).digest("hex").slice(0, 16);
  return `${prefix}_${hash}`;
}

function mapMockStatus(seed: string): VoiceCallStatus {
  const n = parseInt(seed.slice(-2), 16) % 5;
  if (n === 0) return "BUSY";
  if (n === 1) return "NO_ANSWER";
  if (n === 2) return "FAILED";
  return "COMPLETED";
}

export const mockVoiceProvider: VoiceProvider = {
  id: "mock",

  async validateCredentials() {
    return { ok: true };
  },

  async getAccountBalance() {
    return { ok: true, balance: 100000 };
  },

  async initiateCall(_creds, input) {
    const providerCallId = mockId("mock_call", input.idempotencyKey);
    return {
      ok: true,
      simulated: true,
      status: "accepted",
      provider: "mock",
      providerCallId,
    };
  },

  async initiateClickToCall(_creds, input) {
    const providerCallId = mockId("mock_ctc", input.idempotencyKey);
    return {
      ok: true,
      simulated: true,
      status: "accepted",
      provider: "mock",
      providerCallId,
    };
  },

  async getCallStatus(_creds, providerCallId) {
    return { ok: true, status: mapMockStatus(providerCallId) };
  },

  async terminateCall() {
    return { ok: true };
  },

  async getRecording(_creds, providerCallId) {
    return {
      ok: true,
      url: `mock://recording/${providerCallId}`,
    };
  },

  async handleWebhook(_headers, body) {
    const payload = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
    const providerCallId = String(payload.CallSid || payload.provider_call_id || "");
    if (!providerCallId) {
      return { ok: false, events: [], error: "missing_call_id", signatureValid: true };
    }
    const status = String(payload.Status || payload.status || "COMPLETED").toUpperCase();
    const mapped: VoiceCallStatus =
      status === "BUSY"
        ? "BUSY"
        : status === "NO_ANSWER" || status === "NOANSWER"
          ? "NO_ANSWER"
          : status === "FAILED"
            ? "FAILED"
            : status === "RINGING"
              ? "RINGING"
              : status === "ANSWERED" || status === "IN-PROGRESS"
                ? "ANSWERED"
                : "COMPLETED";
    const event: NormalizedCallEvent = {
      providerCallId,
      providerEventId: String(payload.EventId || payload.event_id || `${providerCallId}_${mapped}`),
      status: mapped,
      durationSeconds: Number(payload.Duration || payload.duration || 0) || 0,
      connectedSeconds: Number(payload.TalkTime || payload.connected || 0) || 0,
      recordingUrl: payload.RecordingUrl ? String(payload.RecordingUrl) : undefined,
      rawType: String(payload.EventType || status),
    };
    return { ok: true, events: [event], signatureValid: true };
  },

  async getUsage() {
    return { ok: true, units: 0 };
  },

  getSupportedFeatures() {
    return {
      click_to_call: true,
      outbound_auto: true,
      ivr: true,
      recording: true,
      tts: true,
      dtmf: true,
      transfer: true,
    };
  },
};
