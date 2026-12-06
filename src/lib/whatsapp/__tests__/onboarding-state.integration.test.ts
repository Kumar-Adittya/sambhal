/**
 * Phase 2 — tenant WhatsApp onboarding lifecycle derivation.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { resolveTenantWaOnboardingState } from "@/lib/whatsapp/onboarding-state";
import { parseEmbeddedSignupSessionMessage } from "@/lib/whatsapp/embedded-signup-session";

describe("whatsapp tenant onboarding state", () => {
  it("maps suspended ahead of connected credentials", () => {
    const r = resolveTenantWaOnboardingState({
      suspended_by_admin: true,
      configured: true,
      phone_number_id: "1",
      waba_id: "2",
      raw_connection_status: "connected",
      mode: "live",
    });
    assert.equal(r.state, "SUSPENDED");
    assert.equal(r.tone, "danger");
  });

  it("maps reauth ahead of connected", () => {
    const r = resolveTenantWaOnboardingState({
      reauth_required: true,
      configured: true,
      phone_number_id: "1",
      waba_id: "2",
      raw_connection_status: "connected",
      mode: "live",
    });
    assert.equal(r.state, "REAUTH_REQUIRED");
  });

  it("maps connecting client flag", () => {
    const r = resolveTenantWaOnboardingState({ connecting: true });
    assert.equal(r.state, "CONNECTING");
  });

  it("maps not connected when empty", () => {
    const r = resolveTenantWaOnboardingState({});
    assert.equal(r.state, "NOT_CONNECTED");
  });

  it("maps business/phone setup when token without assets", () => {
    const r = resolveTenantWaOnboardingState({
      configured: true,
      mode: "live",
      raw_connection_status: "pending",
    });
    assert.ok(
      r.state === "BUSINESS_PHONE_SETUP" || r.state === "AUTHORIZATION_PENDING",
    );
  });

  it("maps connected when live assets verified", () => {
    const r = resolveTenantWaOnboardingState({
      configured: true,
      phone_number_id: "pn",
      waba_id: "waba",
      mode: "live",
      raw_connection_status: "connected",
      last_connection_test_ok: true,
      webhook_verify_token_configured: true,
    });
    assert.equal(r.state, "CONNECTED");
    assert.equal(r.tone, "success");
  });

  it("maps error from raw connection_status", () => {
    const r = resolveTenantWaOnboardingState({
      raw_connection_status: "error",
      last_wa_error: "graph_timeout",
      configured: true,
      phone_number_id: "1",
      waba_id: "2",
    });
    assert.equal(r.state, "ERROR");
    assert.match(r.message, /graph_timeout/);
  });

  it("maps webhook pending when live assets present but not connected", () => {
    const r = resolveTenantWaOnboardingState({
      configured: true,
      phone_number_id: "pn",
      waba_id: "waba",
      mode: "live",
      raw_connection_status: "pending",
      webhook_verify_token_configured: true,
    });
    assert.equal(r.state, "WEBHOOK_PENDING");
  });

  it("parses Meta Embedded Signup sessionInfo payloads", () => {
    const a = parseEmbeddedSignupSessionMessage({
      type: "WA_EMBEDDED_SIGNUP",
      event: "FINISH",
      data: {
        phone_number_id: "pn_123",
        waba_id: "waba_456",
        display_phone_number: "+91 99999 00000",
      },
    });
    assert.equal(a?.phone_number_id, "pn_123");
    assert.equal(a?.waba_id, "waba_456");
    assert.ok(a?.display_number?.includes("99999"));

    const b = parseEmbeddedSignupSessionMessage(
      JSON.stringify({
        sessionInfo: { phoneNumberId: "pn_x", wabaId: "waba_y" },
      }),
    );
    assert.equal(b?.phone_number_id, "pn_x");
    assert.equal(b?.waba_id, "waba_y");

    assert.equal(parseEmbeddedSignupSessionMessage({ type: "unrelated" }), null);
  });
});
