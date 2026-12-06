import assert from "node:assert/strict";
import { describe, it, before, after } from "node:test";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

process.env.COMMUNICATIONS_PROVIDER_MODE = "mock";

describe("object storage", () => {
  let tmp = "";
  const saved: Record<string, string | undefined> = {};

  before(async () => {
    for (const k of ["OBJECT_STORAGE_DRIVER", "OBJECT_STORAGE_LOCAL_ROOT", "S3_BUCKET"]) {
      saved[k] = process.env[k];
    }
    tmp = await mkdtemp(path.join(os.tmpdir(), "sambhal-obj-"));
    process.env.OBJECT_STORAGE_DRIVER = "local";
    process.env.OBJECT_STORAGE_LOCAL_ROOT = tmp;
    const { ensureSeeded } = await import("@/lib/db");
    await ensureSeeded();
  });

  after(async () => {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    if (tmp) await rm(tmp, { recursive: true, force: true });
  });

  it("puts and gets tenant objects with key isolation", async () => {
    const { putTenantObject, getTenantObject, createSignedDownload, verifyAppProxySignature } =
      await import("@/lib/storage/object-store");
    const accountA = "11111111-1111-1111-1111-111111111111";
    const accountB = "22222222-2222-2222-2222-222222222222";
    const stored = await putTenantObject({
      accountId: accountA,
      purpose: "inbox",
      fileName: "photo.png",
      contentType: "image/png",
      body: Buffer.from("png-bytes"),
    });
    assert.equal(stored.driver, "local");
    assert.ok(stored.key.startsWith(`${accountA}/`));

    const body = await getTenantObject({
      accountId: accountA,
      key: stored.key,
      driver: "local",
    });
    assert.equal(body.toString(), "png-bytes");

    await assert.rejects(() =>
      getTenantObject({ accountId: accountB, key: stored.key, driver: "local" }),
    );

    const signed = await createSignedDownload({
      accountId: accountA,
      key: stored.key,
      driver: "local",
      expiresInSeconds: 120,
    });
    assert.equal(signed.mode, "app_proxy");
    const u = new URL(signed.url, "http://localhost");
    assert.equal(
      verifyAppProxySignature({
        accountId: u.searchParams.get("account_id")!,
        key: u.searchParams.get("key")!,
        exp: Number(u.searchParams.get("exp")),
        sig: u.searchParams.get("sig")!,
      }),
      true,
    );
  });

  it("stores inbox attachments via object store not only base64", async () => {
    const { sqlOne } = await import("@/lib/db");
    const account = await sqlOne<{ id: string }>(
      `select id from accounts where is_demo=true order by created_at limit 1`,
    );
    assert.ok(account?.id);
    const user = await sqlOne<{ id: string }>(
      `select id from portal_users where account_id=$1 limit 1`,
      [account!.id],
    );
    assert.ok(user?.id);
    const { storeInboxAttachment, readInboxAttachmentBytes } = await import(
      "@/lib/inbox/queries"
    );
    const stored = await storeInboxAttachment({
      accountId: account!.id,
      userId: user!.id,
      fileName: "note.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4 test"),
    });
    const row = await sqlOne<{ storage_key: string | null; content_base64: string | null }>(
      `select storage_key, content_base64 from inbox_attachments where token=$1`,
      [stored.token],
    );
    assert.ok(row?.storage_key);
    assert.equal(row?.content_base64, null);
    const loaded = await readInboxAttachmentBytes(account!.id, stored.token);
    assert.ok(loaded);
    assert.equal(loaded!.buffer.toString(), "%PDF-1.4 test");
  });
});

describe("worker lease", () => {
  before(async () => {
    const { ensureSeeded } = await import("@/lib/db");
    await ensureSeeded();
  });

  it("prevents overlapping leases until expiry", async () => {
    const { acquireWorkerLease, releaseWorkerLease } = await import("@/lib/jobs/worker-lease");
    const name = `test_lease_${Date.now()}`;
    const a = await acquireWorkerLease({ leaseName: name, ttlSeconds: 60, holderId: "a" });
    assert.equal(a.ok, true);
    const b = await acquireWorkerLease({ leaseName: name, ttlSeconds: 60, holderId: "b" });
    assert.equal(b.ok, false);
    if (a.ok) {
      await releaseWorkerLease({ leaseName: name, holderId: a.holderId, result: { ok: true } });
    }
    const c = await acquireWorkerLease({ leaseName: name, ttlSeconds: 60, holderId: "c" });
    assert.equal(c.ok, true);
  });
});
