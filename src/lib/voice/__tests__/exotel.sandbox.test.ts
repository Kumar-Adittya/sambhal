import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { hasExotelEnvCredentials, exotelEnvCredentials, voiceProviderMode } from "@/lib/voice/env";
import { checkExotelConnectivity } from "@/lib/voice/certification";

/**
 * Optional Exotel sandbox connectivity — skipped unless credentials + sandbox/live mode.
 * Never fabricates PASS. Never places PSTN calls.
 */
describe("exotel sandbox connectivity (optional)", () => {
  it("reports BLOCKED skip when credentials or HTTP mode missing", async () => {
    if (hasExotelEnvCredentials() && voiceProviderMode() !== "mock") {
      // Real path below
      return;
    }
    const result = await checkExotelConnectivity(exotelEnvCredentials());
    assert.equal(result.ok, false);
    assert.ok(result.error);
  });

  it("runs Exotel account health when staging env is configured", async () => {
    if (!hasExotelEnvCredentials()) {
      assert.ok(true, "skipped: no EXOTEL_* env credentials");
      return;
    }
    if (voiceProviderMode() === "mock") {
      assert.ok(true, "skipped: VOICE_PROVIDER_MODE=mock disables provider HTTP");
      return;
    }
    const result = await checkExotelConnectivity(exotelEnvCredentials());
    // Do not invent success — assert we attempted HTTP and surface real outcome.
    assert.equal(result.httpAttempted, true);
    assert.equal(result.simulated, false);
    if (!result.ok) {
      assert.ok(result.error, "failure must include provider error");
    }
  });
});
