import type {
  NormalizedCallEvent,
  VoiceProviderFeatures,
  VoiceProviderId,
} from "@/lib/voice/types";
import {
  voiceLiveAuthorized,
  voiceProviderMode,
  voiceStagingCallAuthorized,
} from "@/lib/voice/env";
import { mockVoiceProvider } from "@/lib/voice/adapters/mock";
import { exotelVoiceProvider } from "@/lib/voice/adapters/exotel";
import { stubVoiceProvider } from "@/lib/voice/adapters/stub";

export type VoiceCredentials = {
  apiKey?: string;
  apiToken?: string;
  sid?: string;
  subdomain?: string;
  callerId?: string;
  webhookSecret?: string;
  [key: string]: string | undefined;
};

export type InitiateCallInput = {
  to: string;
  from?: string;
  idempotencyKey: string;
  campaignId?: string;
  recipientId?: string;
  scriptText?: string;
  audioUrl?: string;
  ivrFlowId?: string;
  metadata?: Record<string, string>;
};

export type ClickToCallInput = {
  agentNumber: string;
  customerNumber: string;
  idempotencyKey: string;
  callerId?: string;
  metadata?: Record<string, string>;
};

export type VoiceCallResult = {
  ok: boolean;
  simulated: boolean;
  status: "accepted" | "failed" | "blocked";
  provider: VoiceProviderId;
  providerCallId?: string;
  error?: string;
  permanent?: boolean;
};

export type VoiceProvider = {
  id: VoiceProviderId;
  validateCredentials(creds: VoiceCredentials): Promise<{ ok: boolean; error?: string }>;
  getAccountBalance(creds: VoiceCredentials): Promise<{ ok: boolean; balance?: number; error?: string }>;
  initiateCall(creds: VoiceCredentials, input: InitiateCallInput): Promise<VoiceCallResult>;
  initiateClickToCall(creds: VoiceCredentials, input: ClickToCallInput): Promise<VoiceCallResult>;
  getCallStatus(
    creds: VoiceCredentials,
    providerCallId: string,
  ): Promise<{ ok: boolean; status?: string; error?: string }>;
  terminateCall(
    creds: VoiceCredentials,
    providerCallId: string,
  ): Promise<{ ok: boolean; error?: string }>;
  getRecording(
    creds: VoiceCredentials,
    providerCallId: string,
  ): Promise<{ ok: boolean; url?: string; error?: string }>;
  handleWebhook(
    headers: Headers,
    body: unknown,
    webhookSecret?: string,
  ): Promise<{
    ok: boolean;
    events: NormalizedCallEvent[];
    error?: string;
    signatureValid: boolean;
  }>;
  getUsage(
    creds: VoiceCredentials,
    from: string,
    to: string,
  ): Promise<{ ok: boolean; units?: number; error?: string }>;
  getSupportedFeatures(): VoiceProviderFeatures;
};

const REGISTRY: Record<string, VoiceProvider> = {
  mock: mockVoiceProvider,
  exotel: exotelVoiceProvider,
  knowlarity: stubVoiceProvider("knowlarity"),
  myoperator: stubVoiceProvider("myoperator"),
  ozonetel: stubVoiceProvider("ozonetel"),
};

export function getVoiceProvider(id?: string | null): VoiceProvider {
  const key = (id || "mock").trim().toLowerCase();
  return REGISTRY[key] || mockVoiceProvider;
}

export function listVoiceProviders(): VoiceProvider[] {
  return Object.values(REGISTRY);
}

/**
 * Gate dials at the engine layer.
 * - mock: always allowed (simulated)
 * - sandbox: allowed; real Exotel dials still need VOICE_STAGING_CALL_AUTHORIZED
 * - live: requires VOICE_LIVE_AUTHORIZED=true
 */
export function assertVoiceDialAllowed():
  | { allowed: true; mode: ReturnType<typeof voiceProviderMode> }
  | { allowed: false; reason: string; mode: ReturnType<typeof voiceProviderMode> } {
  const mode = voiceProviderMode();
  if (mode === "mock" || mode === "sandbox") {
    return { allowed: true, mode };
  }
  if (!voiceLiveAuthorized()) {
    return {
      allowed: false,
      reason:
        "Live voice dialing is blocked until VOICE_LIVE_AUTHORIZED=true and operator approval.",
      mode,
    };
  }
  return { allowed: true, mode };
}

/** Whether Exotel (or other) may perform real HTTP against provider APIs. */
export function assertProviderHttpAllowed():
  | { allowed: true; mode: ReturnType<typeof voiceProviderMode> }
  | { allowed: false; reason: string; mode: ReturnType<typeof voiceProviderMode> } {
  const mode = voiceProviderMode();
  if (mode === "mock") {
    return {
      allowed: false,
      reason: "VOICE_PROVIDER_MODE=mock — use mock adapter; provider HTTP disabled",
      mode,
    };
  }
  if (mode === "sandbox") return { allowed: true, mode };
  if (mode === "live" && voiceLiveAuthorized()) return { allowed: true, mode };
  return {
    allowed: false,
    reason: "Provider HTTP requires sandbox mode or live+VOICE_LIVE_AUTHORIZED",
    mode,
  };
}

/** Real PSTN dial (sandbox or live). Health checks do not use this. */
export function assertRealPstnDialAllowed():
  | { allowed: true; mode: ReturnType<typeof voiceProviderMode> }
  | { allowed: false; reason: string; mode: ReturnType<typeof voiceProviderMode> } {
  const mode = voiceProviderMode();
  if (mode === "mock") {
    return { allowed: false, reason: "mock_mode_no_pstn", mode };
  }
  if (mode === "sandbox") {
    if (!voiceStagingCallAuthorized()) {
      return {
        allowed: false,
        reason:
          "Staging PSTN blocked until VOICE_STAGING_CALL_AUTHORIZED=true (explicit operator approval).",
        mode,
      };
    }
    return { allowed: true, mode };
  }
  if (!voiceLiveAuthorized()) {
    return {
      allowed: false,
      reason: "Live PSTN blocked until VOICE_LIVE_AUTHORIZED=true.",
      mode,
    };
  }
  return { allowed: true, mode };
}
