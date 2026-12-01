import assert from "node:assert/strict";
import { describe, it, beforeEach } from "node:test";
import {
  rateLimit,
  rateLimitNamed,
  resetRateLimitBuckets,
  clientIp,
} from "@/lib/security/rate-limit";

describe("in-memory rate limiter", () => {
  beforeEach(() => {
    resetRateLimitBuckets();
  });

  it("allows traffic under the limit and blocks over", () => {
    const policy = { limit: 3, windowMs: 60_000 };
    assert.equal(rateLimit("t1", policy).ok, true);
    assert.equal(rateLimit("t1", policy).ok, true);
    assert.equal(rateLimit("t1", policy).ok, true);
    const blocked = rateLimit("t1", policy);
    assert.equal(blocked.ok, false);
    if (!blocked.ok) {
      assert.ok(blocked.retryAfterSec >= 1);
    }
  });

  it("isolates keys", () => {
    const policy = { limit: 1, windowMs: 60_000 };
    assert.equal(rateLimit("a", policy).ok, true);
    assert.equal(rateLimit("b", policy).ok, true);
    assert.equal(rateLimit("a", policy).ok, false);
  });

  it("named policies are configurable", () => {
    const a = rateLimitNamed("login", "ip-1");
    assert.equal(a.ok, true);
  });

  it("clientIp ignores forwarded headers unless TRUST_PROXY", () => {
    const prev = process.env.TRUST_PROXY;
    delete process.env.TRUST_PROXY;
    delete process.env.VERCEL;
    delete process.env.FLY_APP_NAME;
    const req = new Request("http://localhost/api/x", {
      headers: { "x-forwarded-for": "203.0.113.9" },
    });
    assert.equal(clientIp(req), "unknown");
    process.env.TRUST_PROXY = "true";
    assert.equal(clientIp(req), "203.0.113.9");
    if (prev === undefined) delete process.env.TRUST_PROXY;
    else process.env.TRUST_PROXY = prev;
  });
});
