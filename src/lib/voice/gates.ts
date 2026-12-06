import {
  voiceLiveAuthorized,
  voiceProviderMode,
  voiceStagingCallAuthorized,
} from "@/lib/voice/env";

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
