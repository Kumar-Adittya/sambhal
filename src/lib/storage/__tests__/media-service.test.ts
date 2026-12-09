/**
 * Central media storage: runs against an in-memory S3 (aws-sdk-client-mock), never a real bucket.
 * npm run test:media
 */
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it } from "node:test";
import { mkdtemp, rm, mkdir, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

process.env.COMMUNICATIONS_PROVIDER_MODE = "mock";

// ---------------------------------------------------------------------------
// In-memory S3
// ---------------------------------------------------------------------------
type Obj = { body: Buffer; contentType?: string };
const bucket = new Map<string, Obj>();
const multipart = new Map<string, { key: string; parts: Map<number, Buffer> }>();
let failAll = false;

async function toBuffer(body: unknown): Promise<Buffer> {
  if (Buffer.isBuffer(body)) return body;
  if (body instanceof Uint8Array) return Buffer.from(body);
  if (typeof body === "string") return Buffer.from(body);
  throw new Error("unsupported body in mock");
}
function bodyOf(buf: Buffer) {
  return { transformToByteArray: async () => new Uint8Array(buf) };
}
function unavailable() {
  return Object.assign(new Error("Service Unavailable"), { name: "ServiceUnavailable", $metadata: { httpStatusCode: 503 } });
}
function notFound() {
  return Object.assign(new Error("NoSuchKey"), { name: "NoSuchKey", $metadata: { httpStatusCode: 404 } });
}

async function installS3Mock() {
  const s3 = await import("@aws-sdk/client-s3");
  const { mockClient } = await import("aws-sdk-client-mock");
  const client = new s3.S3Client({
    region: "auto",
    endpoint: "https://s3.mock.local",
    credentials: { accessKeyId: "TESTKEY", secretAccessKey: "TESTSECRET" },
  });
  const m = mockClient(client);
  const guard = <T>(fn: (input: Record<string, unknown>) => Promise<T> | T) => async (input: Record<string, unknown>) => {
    if (failAll) throw unavailable();
    return fn(input);
  };
  m.on(s3.PutObjectCommand).callsFake(
    guard(async (i) => {
      bucket.set(String(i.Key), { body: await toBuffer(i.Body), contentType: i.ContentType as string });
      return { ETag: '"etag"' };
    }),
  );
  m.on(s3.GetObjectCommand).callsFake(
    guard((i) => {
      const o = bucket.get(String(i.Key));
      if (!o) throw notFound();
      const r = typeof i.Range === "string" ? /^bytes=(\d+)-(\d+)$/.exec(i.Range) : null;
      const b = r ? o.body.subarray(Number(r[1]), Number(r[2]) + 1) : o.body;
      return { Body: bodyOf(b), ContentType: o.contentType, ContentLength: b.byteLength } as never;
    }),
  );
  m.on(s3.HeadObjectCommand).callsFake(
    guard((i) => {
      const o = bucket.get(String(i.Key));
      if (!o) throw notFound();
      return { ContentLength: o.body.byteLength, ContentType: o.contentType };
    }),
  );
  m.on(s3.DeleteObjectCommand).callsFake(
    guard((i) => {
      bucket.delete(String(i.Key));
      return {};
    }),
  );
  m.on(s3.DeleteObjectsCommand).callsFake(
    guard((i) => {
      for (const o of (i.Delete as { Objects: { Key: string }[] }).Objects) bucket.delete(o.Key);
      return {};
    }),
  );
  m.on(s3.CopyObjectCommand).callsFake(
    guard((i) => {
      const src = decodeURIComponent(String(i.CopySource).split("/").slice(1).join("/"));
      const o = bucket.get(src);
      if (!o) throw notFound();
      bucket.set(String(i.Key), { ...o });
      return {};
    }),
  );
  m.on(s3.ListObjectsV2Command).callsFake(
    guard((i) => ({
      Contents: [...bucket.entries()]
        .filter(([k]) => k.startsWith(String(i.Prefix || "")))
        .map(([Key, o]) => ({ Key, Size: o.body.byteLength })),
      IsTruncated: false,
    })),
  );
  m.on(s3.CreateMultipartUploadCommand).callsFake(
    guard((i) => {
      const id = `mp-${multipart.size + 1}`;
      multipart.set(id, { key: String(i.Key), parts: new Map() });
      return { UploadId: id };
    }),
  );
  m.on(s3.UploadPartCommand).callsFake(
    guard(async (i) => {
      multipart.get(String(i.UploadId))?.parts.set(Number(i.PartNumber), await toBuffer(i.Body));
      return { ETag: `"p${i.PartNumber}"` };
    }),
  );
  m.on(s3.CompleteMultipartUploadCommand).callsFake(
    guard((i) => {
      const mp = multipart.get(String(i.UploadId));
      if (!mp) throw notFound();
      const parts = [...mp.parts.entries()].sort((a, b) => a[0] - b[0]).map(([, b]) => b);
      bucket.set(mp.key, { body: Buffer.concat(parts) });
      return {};
    }),
  );
  m.on(s3.AbortMultipartUploadCommand).resolves({});
  const { setS3ClientForTests } = await import("@/lib/storage/config");
  setS3ClientForTests(client);
  return m;
}

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------
async function png(width = 800, height = 600) {
  const sharp = (await import("sharp")).default;
  return sharp({ create: { width, height, channels: 3, background: { r: 30, g: 80, b: 200 } } }).png().toBuffer();
}
function mp4(size: number) {
  const b = Buffer.alloc(size, 7);
  b.write("\x00\x00\x00\x18ftypisom", 0, "binary");
  return b;
}
const pdf = () => Buffer.from("%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n");

const ENV_KEYS = [
  "OBJECT_STORAGE_DRIVER",
  "OBJECT_STORAGE_BUCKET",
  "OBJECT_STORAGE_ENDPOINT",
  "OBJECT_STORAGE_REGION",
  "OBJECT_STORAGE_ACCESS_KEY_ID",
  "OBJECT_STORAGE_SECRET_ACCESS_KEY",
  "OBJECT_STORAGE_DIRECT_UPLOAD",
  "OBJECT_STORAGE_LOCAL_ROOT",
];

describe("central media storage (S3 mock)", () => {
  const saved: Record<string, string | undefined> = {};
  let tmp = "";
  const A = { id: "", slug: "media-test-a" };
  const B = { id: "", slug: "media-test-b" };
  let listingA = "";
  let listingB = "";

  before(async () => {
    for (const k of ENV_KEYS) saved[k] = process.env[k];
    tmp = await mkdtemp(path.join(os.tmpdir(), "sambhaal-media-"));
    Object.assign(process.env, {
      OBJECT_STORAGE_DRIVER: "s3",
      OBJECT_STORAGE_BUCKET: "test-bucket",
      OBJECT_STORAGE_ENDPOINT: "https://s3.mock.local",
      OBJECT_STORAGE_REGION: "auto",
      OBJECT_STORAGE_ACCESS_KEY_ID: "TESTKEY",
      OBJECT_STORAGE_SECRET_ACCESS_KEY: "TESTSECRET",
      OBJECT_STORAGE_LOCAL_ROOT: tmp,
    });
    delete process.env.OBJECT_STORAGE_DIRECT_UPLOAD;
    await installS3Mock();
    const { ensureSeeded, sqlOne } = await import("@/lib/db");
    await ensureSeeded();
    for (const t of [A, B]) {
      const row = await sqlOne<{ id: string }>(
        `insert into accounts (slug, status) values ($1,'active')
         on conflict (slug) do update set slug=excluded.slug returning id`,
        [t.slug],
      );
      t.id = row!.id;
      await sqlOne(`insert into microsite_settings (account_id) values ($1) on conflict do nothing returning 1`, [t.id]);
    }
    const mk = async (acct: string, code: string) =>
      (
        await sqlOne<{ id: string }>(
          `insert into listings (account_id, property_code, title, property_type, listing_type, city, locality, price, images)
           values ($1,$2,'Test flat','Apartment','sell','Gurugram','Sector 56',5000000,
                   array['https://images.unsplash.com/photo-1?w=1200'])
           returning id`,
          [acct, code],
        )
      )!.id;
    listingA = await mk(A.id, `MT-A-${Date.now()}`);
    listingB = await mk(B.id, `MT-B-${Date.now()}`);
  });

  after(async () => {
    const { setS3ClientForTests } = await import("@/lib/storage/config");
    setS3ClientForTests(null);
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    if (tmp) await rm(tmp, { recursive: true, force: true });
  });

  beforeEach(() => {
    failAll = false;
  });

  it("1. tenant A property image upload lands under A's tenant/property prefix with metadata and a thumbnail", async () => {
    const svc = await import("@/lib/storage/media-service");
    const asset = await svc.uploadFile({
      tenant: A,
      target: { module: "properties", role: "gallery", entityType: "listing", entityId: listingA },
      fileName: "Living Room.PNG",
      body: await png(),
      uploadedBy: "user-a",
    });
    assert.equal(asset.status, "ready");
    assert.equal(asset.storage_driver, "s3");
    assert.equal(asset.bucket, "test-bucket");
    assert.match(asset.object_key, new RegExp(`^sambhaal/tenants/${A.slug}/properties/${listingA}/gallery/\\d{6}-[0-9a-f]{20}-Living_Room\\.png$`));
    assert.equal(asset.width, 800);
    assert.equal(asset.height, 600);
    assert.equal(asset.visibility, "public");
    assert.ok(asset.thumbnail_key && bucket.has(asset.thumbnail_key), "thumbnail stored");
    assert.ok(bucket.has(asset.object_key));
  });

  it("2. tenant B upload is isolated under B's prefix", async () => {
    const svc = await import("@/lib/storage/media-service");
    const asset = await svc.uploadFile({
      tenant: B,
      target: { module: "properties", role: "gallery", entityType: "listing", entityId: listingB },
      fileName: "b.png",
      body: await png(200, 200),
    });
    assert.ok(asset.object_key.startsWith(`sambhaal/tenants/${B.slug}/properties/${listingB}/`));
    const listA = await svc.listTenantFiles(A.id);
    assert.ok(listA.every((r) => r.tenant_id === A.id));
    assert.ok(!listA.some((r) => r.id === asset.id));
  });

  it("3. microsite logo + banner upload, linked on save, files under microsites/main/", async () => {
    const svc = await import("@/lib/storage/media-service");
    const { syncMicrositeMedia } = await import("@/lib/storage/microsite-media-sync");
    // Browser flow (server mode): init -> PUT bytes.
    const body = await png(400, 120);
    const init = await svc.getSignedUploadUrl({
      tenant: A,
      target: { module: "microsites", role: "logo", entityType: "microsite", entityId: "main" },
      fileName: "logo.png",
      mimeType: "image/png",
      size: body.byteLength,
    });
    assert.equal(init.upload.mode, "server");
    assert.equal(init.upload.url, `/api/media/uploads/${init.asset.id}`);
    const logo = await svc.receiveUploadBody(A, init.asset.id, body);
    assert.equal(logo.status, "ready");
    assert.ok(logo.object_key.startsWith(`sambhaal/tenants/${A.slug}/microsites/main/branding/logo/`));

    const banner = await svc.uploadFile({
      tenant: A,
      target: { module: "microsites", role: "banner", entityType: "microsite", entityId: "main" },
      fileName: "hero.png",
      body: await png(1600, 600),
    });
    const logoUrl = svc.publicUrl(logo);
    const bannerUrl = svc.publicUrl(banner);
    await syncMicrositeMedia(A, { logo_url: logoUrl, banner_images: [bannerUrl, "https://example.com/x.jpg"] });
    const rows = await svc.listTenantFiles(A.id, { module: "microsites", entityId: "main" });
    assert.deepEqual(rows.map((r) => r.role).sort(), ["banner", "logo"]);
    assert.ok(rows.find((r) => r.role === "banner")!.object_key.includes("/microsites/main/banners/"));

    // Published microsite and preview read the same public URL.
    const route = await import("@/app/media/a/[id]/[[...name]]/route");
    const res = await route.GET(new Request(`http://x${logoUrl}`), { params: Promise.resolve({ id: logo.id }) });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("content-type"), "image/png");
    assert.equal(Buffer.from(await res.arrayBuffer()).byteLength, body.byteLength);
  });

  it("4. gallery multiple uploads keep order; first becomes the cover and moves to cover/", async () => {
    const svc = await import("@/lib/storage/media-service");
    const { syncListingMedia } = await import("@/lib/storage/listing-media-sync");
    const { ok, failed } = await svc.uploadMultipleFiles(
      await Promise.all(
        [1, 2, 3].map(async (n) => ({
          tenant: A,
          target: { module: "properties" as const, role: "gallery", entityId: svc.PENDING_ENTITY },
          fileName: `photo-${n}.png`,
          body: await png(300 + n, 200),
        })),
      ),
    );
    assert.equal(failed.length, 0);
    assert.ok(ok.every((a) => a.object_key.includes(`/properties/${svc.PENDING_ENTITY}/gallery/`)));
    const urls = [ok[2], ok[0], ok[1]].map(svc.publicUrl);
    const clean = await syncListingMedia(A, listingA, { images: [...urls, "https://images.unsplash.com/p?w=1"] });
    assert.deepEqual(clean.images, [...urls, "https://images.unsplash.com/p?w=1"]);
    const rows = await svc.listTenantFiles(A.id, { module: "properties", entityId: listingA });
    const cover = rows.find((r) => r.id === ok[2].id)!;
    assert.equal(cover.role, "cover");
    assert.ok(cover.object_key.includes(`/properties/${listingA}/cover/`));
    const gallery = rows.filter((r) => r.role === "gallery" && [ok[0].id, ok[1].id].includes(r.id));
    assert.deepEqual(
      gallery.sort((x, y) => x.sort_order - y.sort_order).map((r) => r.id),
      [ok[0].id, ok[1].id],
    );
    assert.ok(gallery.every((r) => r.object_key.includes(`/properties/${listingA}/gallery/`)));
    assert.ok(!bucket.has(ok[2].object_key), "old pending object removed after move");
  });

  it("5. cross-tenant access is refused everywhere", async () => {
    const svc = await import("@/lib/storage/media-service");
    const { syncListingMedia } = await import("@/lib/storage/listing-media-sync");
    const bAsset = await svc.uploadFile({
      tenant: B,
      target: { module: "properties", role: "document", entityType: "listing", entityId: listingB },
      fileName: "sale-deed.pdf",
      body: pdf(),
    });
    assert.equal(await svc.getFileMetadata(A.id, bAsset.id), null);
    await assert.rejects(() => svc.getSignedDownloadUrl(A.id, bAsset.id), /not_found/);
    assert.equal(await svc.deleteFile(A.id, bAsset.id), false);
    assert.ok(bucket.has(bAsset.object_key), "B's file untouched");
    await assert.rejects(() => svc.moveFile(A, bAsset.id, { module: "general", role: "document" }), /not_found/);
    await assert.rejects(() => svc.assertEntityBelongsToTenant(A.id, "properties", listingB), /not_found/);
    // A cannot attach B's public photo URL to its own listing.
    const bPhoto = await svc.uploadFile({
      tenant: B,
      target: { module: "properties", role: "gallery", entityType: "listing", entityId: listingB },
      fileName: "b2.png",
      body: await png(100, 100),
    });
    const clean = await syncListingMedia(A, listingA, { images: [svc.publicUrl(bPhoto)] });
    assert.deepEqual(clean.images, []);
    // Keys outside the tenant prefix and traversal attempts are rejected.
    assert.throws(() => svc.assertTenantKey(bAsset.object_key, A.slug), /storage_tenant_mismatch/);
    assert.throws(() => svc.assertTenantKey(`sambhaal/tenants/${A.slug}/../${B.slug}/x`, A.slug), /storage_tenant_mismatch/);
    const evilKey = svc.buildMediaKey({ tenantSlug: "../../etc", module: "general", folder: "../images", fileName: "../../passwd" });
    assert.ok(!evilKey.split("/").includes(".."), evilKey);
    assert.ok(evilKey.startsWith("sambhaal/tenants/etc/general/"), evilKey);
  });

  it("6. image replacement deletes the replaced file", async () => {
    const svc = await import("@/lib/storage/media-service");
    const { syncMicrositeMedia } = await import("@/lib/storage/microsite-media-sync");
    const first = await svc.uploadFile({
      tenant: A,
      target: { module: "microsites", role: "favicon", entityType: "microsite", entityId: "main" },
      fileName: "fav.png",
      body: await png(64, 64),
    });
    await syncMicrositeMedia(A, { favicon_url: svc.publicUrl(first) });
    const second = await svc.uploadFile({
      tenant: A,
      target: { module: "microsites", role: "favicon", entityType: "microsite", entityId: "main" },
      fileName: "fav2.png",
      body: await png(32, 32),
    });
    await syncMicrositeMedia(A, { favicon_url: svc.publicUrl(second) });
    assert.equal(await svc.getFileMetadata(A.id, first.id), null);
    assert.ok(!bucket.has(first.object_key) && !bucket.has(first.thumbnail_key || "-"));
    assert.ok((await svc.getFileMetadata(A.id, second.id))?.status === "ready");
  });

  it("7. image deletion: removed from the listing -> row deleted, object and thumbnail gone, public URL 404", async () => {
    const svc = await import("@/lib/storage/media-service");
    const { syncListingMedia } = await import("@/lib/storage/listing-media-sync");
    const a = await svc.uploadFile({
      tenant: A,
      target: { module: "properties", role: "gallery", entityType: "listing", entityId: listingA },
      fileName: "gone.png",
      body: await png(120, 90),
    });
    await syncListingMedia(A, listingA, { images: [svc.publicUrl(a)] });
    await syncListingMedia(A, listingA, { images: [] });
    assert.ok(!bucket.has(a.object_key));
    const route = await import("@/app/media/a/[id]/[[...name]]/route");
    const res = await route.GET(new Request("http://x/media/a/" + a.id), { params: Promise.resolve({ id: a.id }) });
    assert.equal(res.status, 404);
  });

  it("8. private documents are never public; only a tenant-checked signed URL reaches them", async () => {
    const svc = await import("@/lib/storage/media-service");
    const doc = await svc.uploadFile({
      tenant: A,
      target: { module: "properties", role: "document", entityType: "listing", entityId: listingA },
      fileName: "noc.pdf",
      body: pdf(),
    });
    assert.equal(doc.visibility, "private");
    assert.ok(doc.object_key.includes(`/properties/${listingA}/documents/`));
    assert.equal(svc.toClientAsset(doc).url, `/api/media/${doc.id}/download`);
    const route = await import("@/app/media/a/[id]/[[...name]]/route");
    const res = await route.GET(new Request("http://x/media/a/" + doc.id), { params: Promise.resolve({ id: doc.id }) });
    assert.equal(res.status, 404, "public route refuses private files");
    const signed = await svc.getSignedDownloadUrl(A.id, doc.id);
    const u = new URL(signed.url);
    assert.equal(u.searchParams.get("X-Amz-Expires"), String(svc.DOWNLOAD_URL_TTL_SECONDS));
    assert.ok(u.pathname.includes(encodeURIComponent("noc.pdf").replace(/%2E/g, ".")) || u.pathname.includes("noc.pdf"));
    assert.ok(!signed.url.includes("TESTSECRET"), "secret never appears in URLs");
  });

  it("9. large files: 20 MB video uses multipart upload; direct mode allows 150 MB, server mode refuses it", async () => {
    const svc = await import("@/lib/storage/media-service");
    const s3 = await import("@aws-sdk/client-s3");
    const { mockClient } = await import("aws-sdk-client-mock");
    void mockClient;
    const big = mp4(20 * 1024 * 1024);
    const asset = await svc.uploadFile({
      tenant: A,
      target: { module: "properties", role: "video", entityType: "listing", entityId: listingA },
      fileName: "walkthrough.mp4",
      body: big,
      legacyUrl: "/media/listings/test/listing-media/2026/12/x-walkthrough.mp4",
    });
    assert.equal(bucket.get(asset.object_key)?.body.byteLength, big.byteLength);
    assert.ok([...multipart.values()].some((m) => m.key === asset.object_key && m.parts.size === 3));
    void s3;

    await assert.rejects(
      () =>
        svc.getSignedUploadUrl({
          tenant: A,
          target: { module: "properties", role: "video", entityId: listingA },
          fileName: "long.mp4",
          mimeType: "video/mp4",
          size: 150 * 1024 * 1024,
        }),
      /under 9 MB/,
    );
    process.env.OBJECT_STORAGE_DIRECT_UPLOAD = "1";
    try {
      const init = await svc.getSignedUploadUrl({
        tenant: A,
        target: { module: "properties", role: "video", entityId: listingA },
        fileName: "long.mp4",
        mimeType: "video/mp4",
        size: 150 * 1024 * 1024,
      });
      assert.equal(init.upload.mode, "direct");
      const u = new URL(init.upload.url);
      assert.equal(u.searchParams.get("X-Amz-Expires"), String(svc.UPLOAD_URL_TTL_SECONDS));
      assert.ok(u.searchParams.get("X-Amz-SignedHeaders")?.includes("content-type"));
      // Browser PUTs straight to the bucket; then /complete checks the real bytes.
      bucket.set(init.asset.object_key, { body: mp4(150 * 1024 * 1024), contentType: "video/mp4" });
      const done = await svc.completeUpload(A, init.asset.id);
      assert.equal(done.status, "ready");
      // A disguised file is rejected and deleted on completion.
      const fake = await svc.getSignedUploadUrl({
        tenant: A,
        target: { module: "properties", role: "gallery", entityId: listingA },
        fileName: "evil.png",
        mimeType: "image/png",
        size: 20,
      });
      bucket.set(fake.asset.object_key, { body: Buffer.from("<script>alert(1)</sc>").subarray(0, 20) });
      await assert.rejects(() => svc.completeUpload(A, fake.asset.id), /JPG, PNG or WebP/);
      assert.ok(!bucket.has(fake.asset.object_key));
    } finally {
      delete process.env.OBJECT_STORAGE_DIRECT_UPLOAD;
    }
  });

  it("10. storage provider unavailable -> clear 503 error, nothing half-saved", async () => {
    const svc = await import("@/lib/storage/media-service");
    const { mediaErrorResponse } = await import("@/lib/storage/media-api");
    const before = (await svc.listTenantFiles(A.id)).length;
    failAll = true;
    let caught: unknown;
    try {
      await svc.uploadFile({
        tenant: A,
        target: { module: "properties", role: "gallery", entityId: listingA },
        fileName: "x.png",
        body: await png(50, 50),
      });
    } catch (error) {
      caught = error;
    }
    failAll = false;
    assert.equal((caught as Error)?.name, "StorageUnavailableError");
    const res = mediaErrorResponse(caught);
    assert.equal(res.status, 503);
    assert.match(((await res.json()) as { error: string }).error, /isn't reachable/);
    assert.equal((await svc.listTenantFiles(A.id)).length, before, "no DB row for a failed upload");
  });

  it("11. presigned and signed URLs expire", async () => {
    const svc = await import("@/lib/storage/media-service");
    const { sql } = await import("@/lib/db");
    // Upload sessions expire after 15 minutes.
    const init = await svc.getSignedUploadUrl({
      tenant: A,
      target: { module: "properties", role: "gallery", entityId: listingA },
      fileName: "late.png",
      mimeType: "image/png",
      size: 10,
    });
    await sql(`update media_assets set created_at = now() - interval '16 minutes' where id=$1`, [init.asset.id]);
    await assert.rejects(() => svc.receiveUploadBody(A, init.asset.id, Buffer.alloc(10)), /expired/);
    // S3 presigned GET carries its expiry, clamped to at most 7 days.
    const a = await svc.uploadFile({
      tenant: A,
      target: { module: "properties", role: "gallery", entityType: "listing", entityId: listingA },
      fileName: "sign.png",
      body: await png(60, 60),
    });
    const signed = await svc.signAsset(a, { expiresInSeconds: 60 });
    assert.equal(new URL(signed.url).searchParams.get("X-Amz-Expires"), "60");
    // Local-driver signatures stop working after expiry and can't be altered.
    const now = Math.floor(Date.now() / 1000);
    assert.equal(svc.verifyLocalSignature(a.id, now - 1, "file", "inline", "00"), false);
    const exp = now + 60;
    const good = new URL(
      (await svc.signAsset({ ...a, storage_driver: "local" }, { expiresInSeconds: 60, inline: true })).url,
      "http://x",
    );
    const sig = good.searchParams.get("sig")!;
    assert.equal(svc.verifyLocalSignature(a.id, Number(good.searchParams.get("exp")), "file", "inline", sig), true);
    assert.equal(svc.verifyLocalSignature(a.id, exp + 3600, "file", "inline", sig), false);
    assert.equal(svc.verifyLocalSignature(a.id, Number(good.searchParams.get("exp")), "file", "attachment", sig), false);
  });

  it("12. existing images keep rendering: external links and old /media/listings URLs pass through; videos redirect to the bucket", async () => {
    const svc = await import("@/lib/storage/media-service");
    const { syncListingMedia } = await import("@/lib/storage/listing-media-sync");
    const legacy = `/media/listings/${A.id}/listing-media/2026/12/abc-old.jpg`;
    const clean = await syncListingMedia(A, listingA, {
      images: ["https://images.unsplash.com/photo-1?w=1200", legacy],
      video_url: "https://youtube.com/watch?v=1",
    });
    assert.deepEqual(clean.images, ["https://images.unsplash.com/photo-1?w=1200", legacy]);
    assert.equal(clean.video_url, "https://youtube.com/watch?v=1");

    const video = await svc.uploadFile({
      tenant: A,
      target: { module: "properties", role: "video", entityType: "listing", entityId: listingA },
      fileName: "tour.mp4",
      body: mp4(1024),
    });
    const route = await import("@/app/media/a/[id]/[[...name]]/route");
    const res = await route.GET(new Request("http://x/media/a/" + video.id), { params: Promise.resolve({ id: video.id }) });
    assert.equal(res.status, 302);
    const loc = new URL(res.headers.get("location")!);
    assert.equal(loc.host, "test-bucket.s3.mock.local", "virtual-hosted style, as Railway buckets use");
    assert.ok(loc.searchParams.get("X-Amz-Signature"));

    // Thumbnails are served for list views.
    const cover = await svc.uploadFile({
      tenant: A,
      target: { module: "properties", role: "cover", entityType: "listing", entityId: listingA },
      fileName: "cover.png",
      body: await png(900, 600),
    });
    const t = await route.GET(new Request(`http://x/media/a/${cover.id}?v=thumb`), { params: Promise.resolve({ id: cover.id }) });
    assert.equal(t.status, 200);
    assert.equal(t.headers.get("content-type"), "image/webp");
  });

  it("13. migration utility moves old local files and base64 images, is re-runnable and reversible", async () => {
    const { sql, sqlOne } = await import("@/lib/db");
    const mig = await import("@/lib/storage/legacy-migration");
    // An old PR #41 upload on local disk, plus a base64 logo saved by the old microsite editor.
    const oldKey = `${A.id}/listing-media/2026/12/0123456789abcdef01234567-old-photo.png`;
    const oldBytes = await png(640, 480);
    await mkdir(path.dirname(path.join(tmp, oldKey)), { recursive: true });
    await writeFile(path.join(tmp, oldKey), oldBytes);
    const oldUrl = `/media/listings/${oldKey}`;
    const dataUrl = `data:image/png;base64,${(await png(90, 30)).toString("base64")}`;
    await sql(`update listings set images = array['https://images.unsplash.com/keep', $2] where id=$1`, [listingB, oldUrl.replace(A.id, B.id)]);
    const oldKeyB = oldKey.replace(A.id, B.id);
    await mkdir(path.dirname(path.join(tmp, oldKeyB)), { recursive: true });
    await writeFile(path.join(tmp, oldKeyB), oldBytes);
    await sql(`update microsite_settings set logo_url=$2 where account_id=$1`, [B.id, dataUrl]);

    const dry = await mig.migrateLegacyMedia({ apply: false });
    assert.ok(dry.totals.would_migrate >= 2);
    assert.equal((await sqlOne<{ images: string[] }>(`select images from listings where id=$1`, [listingB]))!.images[1], `/media/listings/${oldKeyB}`);

    const report = await mig.migrateLegacyMedia({ apply: true });
    const v = await mig.verifyMigration(report);
    assert.equal(v.failed, 0);
    assert.ok(v.verified >= 2);
    const after = (await sqlOne<{ images: string[] }>(`select images from listings where id=$1`, [listingB]))!.images;
    assert.equal(after[0], "https://images.unsplash.com/keep", "order and external links kept");
    assert.match(after[1], /^\/media\/a\/[0-9a-f-]{36}\//);
    const logo = (await sqlOne<{ logo_url: string }>(`select logo_url from microsite_settings where account_id=$1`, [B.id]))!.logo_url;
    assert.match(logo, /^\/media\/a\//);
    const assetRow = await sqlOne<{ object_key: string }>(`select object_key from media_assets where legacy_url=$1`, [`/media/listings/${oldKeyB}`]);
    assert.ok(assetRow!.object_key.startsWith(`sambhaal/tenants/${B.slug}/properties/${listingB}/gallery/`));
    // Original never deleted.
    const { stat } = await import("node:fs/promises");
    assert.ok(await stat(path.join(tmp, oldKeyB)));
    // Re-run skips everything already moved.
    const again = await mig.migrateLegacyMedia({ apply: true });
    assert.equal(again.entries.filter((e) => e.tenant_id === B.id && e.status === "migrated").length, 0);
    // Rollback restores the old references.
    const restored = await mig.rollbackMigration(report);
    assert.ok(restored >= 2);
    assert.equal((await sqlOne<{ images: string[] }>(`select images from listings where id=$1`, [listingB]))!.images[1], `/media/listings/${oldKeyB}`);
    assert.equal((await sqlOne<{ logo_url: string }>(`select logo_url from microsite_settings where account_id=$1`, [B.id]))!.logo_url, dataUrl);
  });

  it("14. usage report adds up bytes per tenant and module with a cost estimate", async () => {
    const svc = await import("@/lib/storage/media-service");
    const usage = await svc.storageUsage(A.id);
    assert.ok(usage.items.length > 0 && usage.items.every((i) => i.tenant_id === A.id));
    assert.equal(usage.total.bytes, usage.items.reduce((s, i) => s + i.bytes, 0));
    assert.equal(usage.price_usd_per_gb_month, 0.015);
  });
});
