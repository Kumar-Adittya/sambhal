import type { ServerSideEncryption } from "@aws-sdk/client-s3";
/**
 * Production-compatible object storage for attachments and media.
 * Drivers: local (default/dev/test), s3 (AWS / S3-compatible).
 * Never logs credentials. Tenant isolation is encoded in object keys.
 */
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, writeFile, unlink } from "node:fs/promises";
import path from "node:path";

export type StorageDriverName = "local" | "s3" | "db_legacy";

export type StoredObject = {
  driver: StorageDriverName;
  key: string;
  byteSize: number;
  contentType: string;
};

function localRoot() {
  return (
    process.env.OBJECT_STORAGE_LOCAL_ROOT?.trim() ||
    path.join(process.cwd(), ".data", "object-storage")
  );
}

export function resolveStorageDriver(): StorageDriverName {
  const explicit = process.env.OBJECT_STORAGE_DRIVER?.trim().toLowerCase();
  if (explicit === "s3" || explicit === "local" || explicit === "db_legacy") return explicit;
  if (
    process.env.S3_BUCKET?.trim() &&
    (process.env.AWS_ACCESS_KEY_ID?.trim() || process.env.AWS_PROFILE?.trim())
  ) {
    return "s3";
  }
  return "local";
}

/** accountId/purpose/yyyy/mm/random-filename */
export function buildTenantObjectKey(input: {
  accountId: string;
  purpose: string;
  fileName: string;
}) {
  const safeName = input.fileName.replace(/[^a-zA-Z0-9._-]+/g, "_").slice(0, 120) || "file";
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, "0");
  const id = randomBytes(12).toString("hex");
  return `${input.accountId}/${input.purpose}/${y}/${m}/${id}-${safeName}`;
}

function assertKeyBelongsToAccount(key: string, accountId: string) {
  if (!key.startsWith(`${accountId}/`)) {
    throw new Error("storage_tenant_mismatch");
  }
}

async function putLocal(key: string, body: Buffer, contentType: string): Promise<StoredObject> {
  const full = path.join(localRoot(), key);
  await mkdir(path.dirname(full), { recursive: true });
  await writeFile(full, body);
  return { driver: "local", key, byteSize: body.byteLength, contentType };
}

async function getLocal(key: string): Promise<Buffer> {
  const full = path.join(localRoot(), key);
  return readFile(full);
}

async function deleteLocal(key: string) {
  const full = path.join(localRoot(), key);
  try {
    await unlink(full);
  } catch {
    /* ignore missing */
  }
}

async function putS3(key: string, body: Buffer, contentType: string): Promise<StoredObject> {
  const bucket = process.env.S3_BUCKET?.trim();
  if (!bucket) throw new Error("S3_BUCKET_required");
  const { S3Client, PutObjectCommand } = await import("@aws-sdk/client-s3");
  const client = new S3Client({
    region: process.env.AWS_REGION?.trim() || process.env.S3_REGION?.trim() || "ap-south-1",
    endpoint: process.env.S3_ENDPOINT?.trim() || undefined,
    forcePathStyle: process.env.S3_FORCE_PATH_STYLE === "1",
  });
  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: body,
      ContentType: contentType,
      ServerSideEncryption: (process.env.S3_SSE?.trim() || undefined) as
        | ServerSideEncryption
        | undefined,
    }),
  );
  return { driver: "s3", key, byteSize: body.byteLength, contentType };
}

async function getS3(key: string): Promise<Buffer> {
  const bucket = process.env.S3_BUCKET?.trim();
  if (!bucket) throw new Error("S3_BUCKET_required");
  const { S3Client, GetObjectCommand } = await import("@aws-sdk/client-s3");
  const client = new S3Client({
    region: process.env.AWS_REGION?.trim() || process.env.S3_REGION?.trim() || "ap-south-1",
    endpoint: process.env.S3_ENDPOINT?.trim() || undefined,
    forcePathStyle: process.env.S3_FORCE_PATH_STYLE === "1",
  });
  const res = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
  const bytes = await res.Body?.transformToByteArray();
  if (!bytes) throw new Error("s3_empty_body");
  return Buffer.from(bytes);
}

async function deleteS3(key: string) {
  const bucket = process.env.S3_BUCKET?.trim();
  if (!bucket) return;
  const { S3Client, DeleteObjectCommand } = await import("@aws-sdk/client-s3");
  const client = new S3Client({
    region: process.env.AWS_REGION?.trim() || process.env.S3_REGION?.trim() || "ap-south-1",
    endpoint: process.env.S3_ENDPOINT?.trim() || undefined,
    forcePathStyle: process.env.S3_FORCE_PATH_STYLE === "1",
  });
  await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
}

export async function putTenantObject(input: {
  accountId: string;
  purpose: string;
  fileName: string;
  contentType: string;
  body: Buffer;
  driver?: StorageDriverName;
}): Promise<StoredObject> {
  const driver = input.driver || resolveStorageDriver();
  const key = buildTenantObjectKey({
    accountId: input.accountId,
    purpose: input.purpose,
    fileName: input.fileName,
  });
  assertKeyBelongsToAccount(key, input.accountId);
  if (driver === "s3") return putS3(key, input.body, input.contentType);
  if (driver === "db_legacy") {
    return { driver: "db_legacy", key, byteSize: input.body.byteLength, contentType: input.contentType };
  }
  return putLocal(key, input.body, input.contentType);
}

export async function getTenantObject(input: {
  accountId: string;
  key: string;
  driver: StorageDriverName;
}): Promise<Buffer> {
  assertKeyBelongsToAccount(input.key, input.accountId);
  if (input.driver === "s3") return getS3(input.key);
  if (input.driver === "db_legacy") throw new Error("db_legacy_read_via_row");
  return getLocal(input.key);
}

export async function deleteTenantObject(input: {
  accountId: string;
  key: string;
  driver: StorageDriverName;
}) {
  assertKeyBelongsToAccount(input.key, input.accountId);
  if (input.driver === "s3") return deleteS3(input.key);
  if (input.driver === "db_legacy") return;
  return deleteLocal(input.key);
}

/**
 * Short-lived signed URL for S3, or HMAC token URL for local/proxy downloads.
 * Expiry enforced by signature timestamp.
 */
export async function createSignedDownload(input: {
  accountId: string;
  key: string;
  driver: StorageDriverName;
  expiresInSeconds?: number;
  fileName?: string;
}): Promise<{ url: string; expires_at: string; mode: "s3_presign" | "app_proxy" }> {
  assertKeyBelongsToAccount(input.key, input.accountId);
  const ttl = Math.min(Math.max(input.expiresInSeconds ?? 300, 30), 3600);
  const expiresAt = new Date(Date.now() + ttl * 1000);

  if (input.driver === "s3" && process.env.S3_BUCKET?.trim()) {
    const bucket = process.env.S3_BUCKET.trim();
    const { S3Client, GetObjectCommand } = await import("@aws-sdk/client-s3");
    const { getSignedUrl } = await import("@aws-sdk/s3-request-presigner");
    const client = new S3Client({
      region: process.env.AWS_REGION?.trim() || process.env.S3_REGION?.trim() || "ap-south-1",
      endpoint: process.env.S3_ENDPOINT?.trim() || undefined,
      forcePathStyle: process.env.S3_FORCE_PATH_STYLE === "1",
    });
    const url = await getSignedUrl(
      client,
      new GetObjectCommand({
        Bucket: bucket,
        Key: input.key,
        ResponseContentDisposition: input.fileName
          ? `attachment; filename="${input.fileName.replace(/"/g, "")}"`
          : undefined,
      }),
      { expiresIn: ttl },
    );
    return { url, expires_at: expiresAt.toISOString(), mode: "s3_presign" };
  }

  const secret =
    process.env.OBJECT_STORAGE_SIGNING_SECRET?.trim() ||
    process.env.PORTAL_CREDENTIALS_KEY?.trim() ||
    "local-object-storage-signing";
  const exp = Math.floor(expiresAt.getTime() / 1000);
  const payload = `${input.accountId}:${input.key}:${exp}`;
  const sig = createHmac("sha256", secret).update(payload).digest("hex");
  const q = new URLSearchParams({
    account_id: input.accountId,
    key: input.key,
    exp: String(exp),
    sig,
  });
  return {
    url: `/api/storage/download?${q.toString()}`,
    expires_at: expiresAt.toISOString(),
    mode: "app_proxy",
  };
}

export function verifyAppProxySignature(input: {
  accountId: string;
  key: string;
  exp: number;
  sig: string;
}): boolean {
  if (!Number.isFinite(input.exp) || input.exp * 1000 < Date.now()) return false;
  try {
    assertKeyBelongsToAccount(input.key, input.accountId);
  } catch {
    return false;
  }
  const secret =
    process.env.OBJECT_STORAGE_SIGNING_SECRET?.trim() ||
    process.env.PORTAL_CREDENTIALS_KEY?.trim() ||
    "local-object-storage-signing";
  const payload = `${input.accountId}:${input.key}:${input.exp}`;
  const expected = createHmac("sha256", secret).update(payload).digest("hex");
  try {
    const a = Buffer.from(expected, "hex");
    const b = Buffer.from(input.sig, "hex");
    if (a.length !== b.length) return false;
    return timingSafeEqual(a, b);
  } catch {
    return false;
  }
}
