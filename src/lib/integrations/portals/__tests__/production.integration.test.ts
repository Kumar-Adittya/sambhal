import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { ensureSeeded, sqlOne } from "@/lib/db";
import {
  getPortalCapabilityMatrix,
  listPortalCapabilityMatrices,
  summarizeCapabilitySupport,
} from "../capability-registry";
import {
  clearPortalCredentials,
  getCredentialStatus,
  savePortalCredentials,
  testPortalConnection,
} from "../credentials-manager";
import { validatePortalEnvironment } from "../env-validation";
import { buildCsvFeed, buildXmlFeed, generatePortalFeed, validateFeedPayloads } from "../feeds";
import { maskPii } from "../pii";
import {
  activatePortalIntegration,
  getOperationalHealth,
  sweepDeadLetterJobs,
} from "../production-ops";
import { verifyPortalWebhook } from "../webhook-auth";
import { createHmac } from "node:crypto";
import type { PortalPropertyPayload } from "../types";

describe("Phase 5 — production readiness", () => {
  let auraId = "";

  before(async () => {
    await ensureSeeded();
    const aura = await sqlOne<{ id: string }>(`select id from accounts where slug='aura-estates'`);
    assert.ok(aura);
    auraId = aura.id;
  });

  it("capability matrix never marks portals production_ready", () => {
    const matrices = listPortalCapabilityMatrices();
    assert.equal(matrices.length, 5);
    for (const m of matrices) {
      assert.equal(m.production_ready, false);
      assert.equal(m.adapter_class, "placeholder");
      assert.equal(m.capabilities.length, 8);
      for (const c of m.capabilities) {
        assert.ok(["supported", "unsupported", "unknown"].includes(c.status));
        assert.equal(c.last_verified_at, null);
      }
    }
  });

  it("summarizes supported vs unknown capabilities per portal", () => {
    const s = summarizeCapabilitySupport("justdial");
    assert.ok(s.supported.includes("csv_export"));
    assert.ok(s.unsupported.includes("lead_webhook"));
  });

  it("encrypts credentials and never returns secrets in status", async () => {
    const saved = await savePortalCredentials({
      accountId: auraId,
      portalCode: "housing",
      credentials: {
        client_id: "demo-client",
        client_secret: "super-secret-value",
        api_key: "key-123",
      },
    });
    assert.equal(saved.ok, true);
    if (!saved.ok) return;
    assert.ok(saved.status.has_credentials);
    assert.ok(saved.status.configured_fields.includes("client_secret"));
    assert.equal(saved.status.secrets, null);

    const status = await getCredentialStatus(auraId, "housing");
    assert.equal(status.secrets, null);
    assert.ok(!JSON.stringify(status).includes("super-secret-value"));
  });

  it("connection test does not claim live Connected", async () => {
    await savePortalCredentials({
      accountId: auraId,
      portalCode: "magicbricks",
      credentials: { api_key: "mb-key", account_id: "acc-1" },
    });
    const result = await testPortalConnection({
      accountId: auraId,
      portalCode: "magicbricks",
    });
    assert.equal(result.production_verified, false);
    assert.notEqual(result.status, "connected");

    const row = await sqlOne<{ connection_status: string; can_publish: boolean }>(
      `select connection_status, can_publish from portal_accounts
       where account_id=$1 and portal_code='magicbricks'`,
      [auraId],
    );
    assert.ok(row);
    assert.notEqual(row.connection_status, "connected");
    assert.equal(row.can_publish, false);
  });

  it("activate sets partially_connected, not connected", async () => {
    await savePortalCredentials({
      accountId: auraId,
      portalCode: "99acres",
      credentials: { feed_username: "u", feed_password: "p" },
    });
    const act = await activatePortalIntegration({
      accountId: auraId,
      portalCode: "99acres",
    });
    assert.equal(act.ok, true);
    if (!act.ok) return;
    assert.equal(act.status, "partially_connected");
    assert.equal(act.production_ready, false);
  });

  it("clears credentials on disconnect path", async () => {
    await clearPortalCredentials({ accountId: auraId, portalCode: "nobroker" });
    const status = await getCredentialStatus(auraId, "nobroker");
    assert.equal(status.has_credentials, false);
  });

  it("builds and validates XML/CSV feeds without claiming published", () => {
    const sample: PortalPropertyPayload = {
      listingId: "11111111-1111-4111-8111-111111111111",
      propertyCode: "AE-101",
      title: "Test Home",
      propertyType: "Apartment",
      listingType: "buy",
      category: "residential",
      city: "Mumbai",
      locality: "Worli",
      price: 1000000,
      negotiable: true,
      availability: "available",
    };
    const xml = buildXmlFeed({
      portalCode: "99acres",
      accountSlug: "aura-estates",
      payloads: [sample],
    });
    assert.match(xml, /authorized_export_not_published/);
    assert.match(xml, /AE-101/);
    const csv = buildCsvFeed([sample]);
    assert.match(csv, /property_code/);
    const validation = validateFeedPayloads([sample]);
    assert.equal(validation.ok, true);
  });

  it("generates feed export history for tenant", async () => {
    const feed = await generatePortalFeed({
      accountId: auraId,
      accountSlug: "aura-estates",
      portalCode: "justdial",
      format: "csv",
    });
    assert.equal(feed.ok, true);
    if (!feed.ok) return;
    assert.equal(feed.publication_claim, "authorized_export_not_published");
    assert.ok(feed.body.includes("property_code"));
  });

  it("masks PII and secrets in logs", () => {
    const masked = maskPii({
      mobile: "9876543210",
      email: "buyer@example.com",
      client_secret: "abc",
      nested: { api_key: "xyz" },
    }) as Record<string, unknown>;
    assert.notEqual(masked.mobile, "9876543210");
    assert.equal(masked.client_secret, "[REDACTED]");
    assert.equal((masked.nested as { api_key: string }).api_key, "[REDACTED]");
  });

  it("validates webhook HMAC signatures", () => {
    const secret = "phase5-hmac";
    process.env.PORTAL_WEBHOOK_SECRET = secret;
    const body = JSON.stringify({ enquiryId: "1", name: "A", mobile: "9000000000" });
    const digest = createHmac("sha256", secret).update(body).digest("hex");
    const req = new Request("http://localhost/api/webhooks/portals/99acres", {
      method: "POST",
      headers: { "x-sambhal-signature": `sha256=${digest}` },
      body,
    });
    const auth = verifyPortalWebhook(req, "99acres", body);
    assert.equal(auth.ok, true);
    assert.equal(auth.method, "hmac");
    delete process.env.PORTAL_WEBHOOK_SECRET;
  });

  it("reports env validation and operational health", async () => {
    const env = validatePortalEnvironment();
    assert.equal(env.ok_for_demo, true);
    assert.ok(Array.isArray(env.checks));
    const health = await getOperationalHealth(auraId);
    assert.ok(health.connections.length >= 1);
    assert.ok(health.capability_summary.every((c) => c.production_ready === false));
  });

  it("sweeps exhausted failed jobs into dead letter", async () => {
    const listing = await sqlOne<{ id: string }>(
      `select id from listings where account_id=$1 limit 1`,
      [auraId],
    );
    assert.ok(listing);
    const job = await sqlOne<{ id: string }>(
      `insert into portal_publish_jobs
        (account_id, listing_id, portal_code, action, status, demo, attempts, max_attempts, last_error)
       values ($1,$2,'housing','publish','failed',true,3,3,'exhausted')
       returning id`,
      [auraId, listing.id],
    );
    assert.ok(job);
    const swept = await sweepDeadLetterJobs(auraId);
    assert.ok(swept.moved >= 1);
    const dl = await sqlOne<{ id: string }>(
      `select id from portal_dead_letter_jobs where source_job_id=$1 and job_kind='publish'`,
      [job.id],
    );
    assert.ok(dl);
  });

  it("tenant isolation: NestFind cannot read Aura credential status as own", async () => {
    const nest = await sqlOne<{ id: string }>(`select id from accounts where slug='nestfind'`);
    assert.ok(nest);
    await savePortalCredentials({
      accountId: auraId,
      portalCode: "housing",
      credentials: { api_key: "aura-only-key" },
    });
    const nestStatus = await getCredentialStatus(nest.id, "housing");
    // Nest may or may not have creds; must not surface Aura hint
    const auraStatus = await getCredentialStatus(auraId, "housing");
    assert.ok(auraStatus.has_credentials);
    if (nestStatus.credentials_hint) {
      assert.notEqual(nestStatus.credentials_hint, auraStatus.credentials_hint);
    }
  });

  it("matrix documents unknown publish APIs honestly", () => {
    const housing = getPortalCapabilityMatrix("housing");
    const publish = housing.capabilities.find((c) => c.key === "property_publish");
    assert.ok(publish);
    assert.equal(publish.status, "unknown");
    assert.equal(publish.approval_status, "pending");
  });
});
