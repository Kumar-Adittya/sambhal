import type { VoiceProviderMode } from "@/lib/voice/types";

export function voiceProviderMode(): VoiceProviderMode {
  const raw = (process.env.VOICE_PROVIDER_MODE || "mock").trim().toLowerCase();
  if (raw === "live" || raw === "sandbox" || raw === "mock") return raw;
  return "mock";
}

/** Production PSTN requires explicit operator authorization. */
export function voiceLiveAuthorized(): boolean {
  return (process.env.VOICE_LIVE_AUTHORIZED || "").trim().toLowerCase() === "true";
}

/**
 * Staging/sandbox Exotel dials require a separate operator flag.
 * Connectivity health checks do not require this; initiateCall does.
 */
export function voiceStagingCallAuthorized(): boolean {
  return (process.env.VOICE_STAGING_CALL_AUTHORIZED || "").trim().toLowerCase() === "true";
}

/** When true, dials skip wallet reserve/release (certification / automated tests only). */
export function voiceCertificationDryRun(): boolean {
  return (process.env.VOICE_CERTIFICATION_DRY_RUN || "").trim().toLowerCase() === "true";
}

/**
 * DND enforcement:
 * - local: suppression_list only (default)
 * - provider: local + optional provider DND flag in credentials public_config
 * - required: block if external/provider DND verification is unavailable
 */
export function voiceDndEnforcement(): "local" | "provider" | "required" {
  const raw = (process.env.VOICE_DND_ENFORCEMENT || "local").trim().toLowerCase();
  if (raw === "provider" || raw === "required") return raw;
  return "local";
}

export function defaultVoiceProviderId(): string {
  const id = (process.env.VOICE_DEFAULT_PROVIDER || "mock").trim().toLowerCase();
  return id || "mock";
}

export function voiceCallingHoursDefault() {
  return {
    start: process.env.VOICE_DEFAULT_HOURS_START?.trim() || "09:00",
    end: process.env.VOICE_DEFAULT_HOURS_END?.trim() || "19:00",
    days: [1, 2, 3, 4, 5, 6] as number[],
  };
}

/** Platform Exotel env credentials (never commit secrets). */
export function exotelEnvCredentials(): {
  apiKey?: string;
  apiToken?: string;
  sid?: string;
  subdomain?: string;
  callerId?: string;
  webhookSecret?: string;
} {
  return {
    apiKey: process.env.EXOTEL_API_KEY?.trim() || undefined,
    apiToken: process.env.EXOTEL_API_TOKEN?.trim() || undefined,
    sid: process.env.EXOTEL_SID?.trim() || undefined,
    subdomain: process.env.EXOTEL_SUBDOMAIN?.trim() || undefined,
    callerId: process.env.EXOTEL_CALLER_ID?.trim() || undefined,
    webhookSecret: process.env.EXOTEL_WEBHOOK_SECRET?.trim() || undefined,
  };
}

export function hasExotelEnvCredentials(): boolean {
  const c = exotelEnvCredentials();
  return Boolean(c.apiKey && c.apiToken && c.sid);
}
