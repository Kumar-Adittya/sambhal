import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { checkCsrf, isCsrfExemptPath } from "@/lib/security/csrf";

describe("CSRF origin checks", () => {
  it("exempts webhooks and public enquiry paths", () => {
    assert.equal(isCsrfExemptPath("/api/webhooks/portals/99acres"), true);
    assert.equal(isCsrfExemptPath("/api/billing/webhook"), true);
    assert.equal(isCsrfExemptPath("/api/cta"), true);
    assert.equal(isCsrfExemptPath("/api/leads"), true);
    assert.equal(isCsrfExemptPath("/api/ads/oauth/callback"), true);
    assert.equal(isCsrfExemptPath("/api/listings"), false);
  });

  it("allows same-origin mutating requests", () => {
    const req = new Request("http://127.0.0.1:3851/api/listings", {
      method: "POST",
      headers: {
        host: "127.0.0.1:3851",
        origin: "http://127.0.0.1:3851",
      },
    });
    assert.equal(checkCsrf(req, "/api/listings").ok, true);
  });

  it("rejects foreign origin on protected mutating routes", () => {
    const req = new Request("http://127.0.0.1:3851/api/listings", {
      method: "POST",
      headers: {
        host: "127.0.0.1:3851",
        origin: "https://evil.example",
      },
    });
    const result = checkCsrf(req, "/api/listings");
    assert.equal(result.ok, false);
  });

  it("skips CSRF on GET", () => {
    const req = new Request("http://127.0.0.1:3851/api/listings", {
      method: "GET",
      headers: { host: "127.0.0.1:3851", origin: "https://evil.example" },
    });
    assert.equal(checkCsrf(req, "/api/listings").ok, true);
  });

  it("allows X-Requested-With sambhal header", () => {
    const req = new Request("http://127.0.0.1:3851/api/listings", {
      method: "PATCH",
      headers: {
        host: "127.0.0.1:3851",
        "x-requested-with": "sambhal",
      },
    });
    assert.equal(checkCsrf(req, "/api/listings").ok, true);
  });
});
