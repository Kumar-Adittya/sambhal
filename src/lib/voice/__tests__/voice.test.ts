import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { normalizeVoicePhone, isValidDialablePhone, maskPhone } from "@/lib/voice/phone";
import { isWithinCallingHours } from "@/lib/voice/compliance";
import { validateIvrFlow } from "@/lib/voice/ivr";
import { assertVoiceDialAllowed, getVoiceProvider } from "@/lib/voice/provider";
import { mockVoiceProvider } from "@/lib/voice/adapters/mock";

describe("voice phone helpers", () => {
  it("normalizes Indian mobiles", () => {
    assert.equal(normalizeVoicePhone("9876543210"), "919876543210");
    assert.equal(normalizeVoicePhone("+91 98765 43210"), "919876543210");
    assert.equal(normalizeVoicePhone("123"), null);
    assert.equal(isValidDialablePhone("9876543210"), true);
  });

  it("masks numbers", () => {
    assert.equal(maskPhone("919876543210", false), "******3210");
    assert.equal(maskPhone("919876543210", true), "+919876543210");
  });
});

describe("calling hours", () => {
  it("allows weekday mid-day IST", () => {
    const ok = isWithinCallingHours({
      now: new Date("2026-01-07T12:00:00Z"),
      timezone: "Asia/Kolkata",
      hours: { start: "09:00", end: "19:00", days: [1, 2, 3, 4, 5, 6] },
    });
    assert.equal(ok, true);
  });

  it("blocks Sunday by default days", () => {
    const ok = isWithinCallingHours({
      now: new Date("2026-01-04T10:00:00Z"),
      timezone: "Asia/Kolkata",
      hours: { start: "09:00", end: "19:00", days: [1, 2, 3, 4, 5, 6] },
    });
    assert.equal(ok, false);
  });
});

describe("IVR validation", () => {
  it("requires start and end", () => {
    const bad = validateIvrFlow({ nodes: [], edges: [] }, "mock");
    assert.equal(bad.ok, false);
  });

  it("accepts a minimal valid mock flow", () => {
    const ok = validateIvrFlow(
      {
        nodes: [
          { id: "s", type: "start" },
          { id: "e", type: "end" },
        ],
        edges: [{ id: "x", from: "s", to: "e" }],
      },
      "mock",
    );
    assert.equal(ok.ok, true);
  });

  it("blocks IVR on stub providers", () => {
    const result = validateIvrFlow(
      {
        nodes: [
          { id: "s", type: "start" },
          { id: "e", type: "end" },
        ],
        edges: [{ id: "x", from: "s", to: "e" }],
      },
      "knowlarity",
    );
    assert.equal(result.ok, false);
  });
});

describe("voice providers", () => {
  it("mock accepts click-to-call without live credentials", async () => {
    const result = await mockVoiceProvider.initiateClickToCall(
      {},
      {
        agentNumber: "919111111111",
        customerNumber: "919222222222",
        idempotencyKey: "test-key-1",
      },
    );
    assert.equal(result.ok, true);
    assert.equal(result.simulated, true);
    assert.ok(result.providerCallId);
  });

  it("stub providers refuse dials", async () => {
    const p = getVoiceProvider("ozonetel");
    const result = await p.initiateCall({}, { to: "919876543210", idempotencyKey: "x" });
    assert.equal(result.ok, false);
    assert.equal(result.status, "blocked");
  });

  it("maps mock webhook statuses", async () => {
    const handled = await mockVoiceProvider.handleWebhook(new Headers(), {
      CallSid: "mock_call_abc",
      Status: "BUSY",
      EventId: "evt1",
    });
    assert.equal(handled.ok, true);
    assert.equal(handled.events[0]?.status, "BUSY");
  });
});

describe("live dial gate", () => {
  it("allows mock mode by default", () => {
    const prev = process.env.VOICE_PROVIDER_MODE;
    process.env.VOICE_PROVIDER_MODE = "mock";
    delete process.env.VOICE_LIVE_AUTHORIZED;
    assert.equal(assertVoiceDialAllowed().allowed, true);
    process.env.VOICE_PROVIDER_MODE = prev;
  });

  it("blocks live without authorization", () => {
    const prevMode = process.env.VOICE_PROVIDER_MODE;
    const prevAuth = process.env.VOICE_LIVE_AUTHORIZED;
    process.env.VOICE_PROVIDER_MODE = "live";
    process.env.VOICE_LIVE_AUTHORIZED = "false";
    const gate = assertVoiceDialAllowed();
    assert.equal(gate.allowed, false);
    process.env.VOICE_PROVIDER_MODE = prevMode;
    process.env.VOICE_LIVE_AUTHORIZED = prevAuth;
  });
});
