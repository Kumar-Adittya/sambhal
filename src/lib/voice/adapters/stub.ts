import type { VoiceProvider } from "@/lib/voice/provider";
import type { VoiceProviderId } from "@/lib/voice/types";

/** Blocked providers — no fabricated API success until docs + account eligibility verified. */
export function stubVoiceProvider(id: Exclude<VoiceProviderId, "mock" | "exotel">): VoiceProvider {
  const blocked = {
    ok: false as const,
    simulated: false as const,
    status: "blocked" as const,
    provider: id,
    error: `${id} adapter is blocked until official API eligibility is verified.`,
    permanent: true as const,
  };

  return {
    id,
    async validateCredentials() {
      return { ok: false, error: blocked.error };
    },
    async getAccountBalance() {
      return { ok: false, error: blocked.error };
    },
    async initiateCall() {
      return blocked;
    },
    async initiateClickToCall() {
      return blocked;
    },
    async getCallStatus() {
      return { ok: false, error: blocked.error };
    },
    async terminateCall() {
      return { ok: false, error: blocked.error };
    },
    async getRecording() {
      return { ok: false, error: blocked.error };
    },
    async handleWebhook() {
      return {
        ok: false,
        events: [],
        error: blocked.error,
        signatureValid: false,
      };
    },
    async getUsage() {
      return { ok: false, error: blocked.error };
    },
    getSupportedFeatures() {
      return {
        click_to_call: false,
        outbound_auto: false,
        ivr: false,
        recording: false,
        tts: false,
        dtmf: false,
        transfer: false,
      };
    },
  };
}
