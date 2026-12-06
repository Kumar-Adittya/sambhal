import type { VoiceProviderMode } from "@/lib/voice/types";

export function voiceProviderMode(): VoiceProviderMode {
  const raw = (process.env.VOICE_PROVIDER_MODE || "mock").trim().toLowerCase();
  if (raw === "live" || raw === "sandbox" || raw === "mock") return raw;
  return "mock";
}

/** Live PSTN requires explicit operator authorization. */
export function voiceLiveAuthorized(): boolean {
  return (process.env.VOICE_LIVE_AUTHORIZED || "").trim().toLowerCase() === "true";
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
