import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { getPortalAdapter, getPortalCatalog, listPortalAdapters } from "../registry";
import { PORTAL_CODES, type PortalPropertyPayload } from "../types";
import { encryptPortalCredentials, decryptPortalCredentials } from "../crypto";

const sampleProperty: PortalPropertyPayload = {
  listingId: "00000000-0000-4000-8000-000000000001",
  propertyCode: "AE-101",
  title: "Sea-facing 4BHK in Worli",
  propertyType: "Apartment",
  listingType: "buy",
  category: "residential",
  city: "Mumbai",
  locality: "Worli",
  address: "Worli Sea Face",
  price: 185000000,
  negotiable: true,
  bhk: 4,
  bathrooms: 4,
  area: 2800,
  areaUnit: "sqft",
  furnishing: "Semi-furnished",
  description: "Corner sea-facing residence",
  images: ["https://example.com/a.jpg"],
  amenities: ["Pool"],
  availability: "ready_to_move",
};

describe("Phase 1 — portal adapter registry", () => {
  it("registers all five target portals", () => {
    const adapters = listPortalAdapters();
    assert.equal(adapters.length, 5);
    assert.deepEqual(
      adapters.map((a) => a.code).sort(),
      [...PORTAL_CODES].sort(),
    );

    const catalog = getPortalCatalog();
    assert.equal(catalog.length, 5);
    for (const entry of catalog) {
      assert.ok(entry.name.length > 0);
      assert.ok(entry.setupInstructions.length > 0);
      assert.ok(entry.apiAvailabilityNote.length > 0);
      assert.ok(entry.capabilities.connect);
      assert.ok(entry.capabilities.validateProperty);
    }
  });

  it("exposes the common adapter interface on every portal", async () => {
    for (const code of PORTAL_CODES) {
      const adapter = getPortalAdapter(code);
      assert.equal(typeof adapter.connect, "function");
      assert.equal(typeof adapter.validateProperty, "function");
      assert.equal(typeof adapter.publishProperty, "function");
      assert.equal(typeof adapter.updateProperty, "function");
      assert.equal(typeof adapter.removeProperty, "function");
      assert.equal(typeof adapter.normalizeLead, "function");
      assert.equal(typeof adapter.mapProperty, "function");
    }
  });
});

describe("Phase 1 — mock adapters never fake live publication", () => {
  for (const code of PORTAL_CODES) {
    it(`${code}: demo connect is Demo Mode`, async () => {
      const adapter = getPortalAdapter(code);
      const result = await adapter.connect({
        accountId: "acct",
        portalCode: code,
        mode: "demo",
      });
      assert.equal(result.demo, true);
      assert.equal(result.status, "demo_mode");
      assert.match(result.message, /Demo Mode/i);
    });

    it(`${code}: live without credentials awaits credentials`, async () => {
      const adapter = getPortalAdapter(code);
      const result = await adapter.connect({
        accountId: "acct",
        portalCode: code,
        mode: "live",
      });
      assert.equal(result.status, "awaiting_credentials");
      assert.equal(result.canPublish, false);
    });

    it(`${code}: live with credentials stays Pending Approval (not Connected publish)`, async () => {
      const adapter = getPortalAdapter(code);
      const result = await adapter.connect({
        accountId: "acct",
        portalCode: code,
        mode: "live",
        credentials: { api_key: "partner-key", email: "broker@example.com" },
      });
      assert.equal(result.status, "pending_approval");
      assert.equal(result.canPublish, false);
      assert.notEqual(result.status, "connected");
    });

    it(`${code}: demo publish is demo_simulated, never published`, async () => {
      const adapter = getPortalAdapter(code);
      if (!adapter.capabilities.publishProperty) return;
      const result = await adapter.publishProperty(
        { accountId: "acct", portalCode: code, mode: "demo" },
        sampleProperty,
      );
      assert.equal(result.demo, true);
      assert.equal(result.status, "demo_simulated");
      assert.notEqual(result.status, "published");
      assert.match(result.message, /not a real portal publication/i);
    });

    it(`${code}: live publish stays publishing_pending, never published`, async () => {
      const adapter = getPortalAdapter(code);
      if (!adapter.capabilities.publishProperty) return;
      const result = await adapter.publishProperty(
        {
          accountId: "acct",
          portalCode: code,
          mode: "live",
          credentials: { api_key: "x" },
        },
        sampleProperty,
      );
      assert.equal(result.status, "publishing_pending");
      assert.equal(result.ok, false);
      assert.notEqual(result.status, "published");
    });
  }
});

describe("Phase 1 — validation and mappers", () => {
  it("flags missing required fields without inventing success", async () => {
    const adapter = getPortalAdapter("99acres");
    const result = await adapter.validateProperty(
      { accountId: "acct", portalCode: "99acres", mode: "demo" },
      { ...sampleProperty, title: "", city: "", price: 0 },
    );
    assert.equal(result.ok, false);
    assert.ok(result.issues.some((i) => i.severity === "error" && i.field === "title"));
    assert.ok(result.issues.some((i) => i.severity === "error" && i.field === "city"));
    assert.ok(result.issues.some((i) => i.severity === "error" && i.field === "price"));
  });

  it("maps portal-specific previews for each adapter", () => {
    for (const code of PORTAL_CODES) {
      const adapter = getPortalAdapter(code);
      const mapped = adapter.mapProperty(sampleProperty);
      assert.equal(typeof mapped, "object");
      assert.ok(mapped);
      assert.ok(Object.keys(mapped).length > 0);
    }
  });
});

describe("Phase 1 — credential encryption", () => {
  it("round-trips encrypted portal credentials", () => {
    const encrypted = encryptPortalCredentials({
      api_key: "secret-value",
      email: "meera@auraestates.in",
    });
    assert.match(encrypted, /^v1:/);
    const decrypted = decryptPortalCredentials(encrypted);
    assert.deepEqual(decrypted, {
      api_key: "secret-value",
      email: "meera@auraestates.in",
    });
  });
});
