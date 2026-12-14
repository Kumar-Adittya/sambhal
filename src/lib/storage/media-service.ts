/**
 * Centralized media storage service. Every module that stores a file (properties,
 * microsites, agents, company, users, campaigns, WhatsApp, general) goes through here.
 *
 * - Objects live under  <prefix>/tenants/<tenant-slug>/<module>/<entity-id>/<folder>/<random>-<name>
 *   ("folders" are key prefixes; nothing is created up front).
 * - Every object has a media_assets row tied to tenant_id; authorization is always
 *   tenant_id from the server-side session, never a slug or id from the browser.
 * - Public files are served at /media/a/<asset-id>/<name> (302 to a short-lived presigned URL);
 *   private files only through an authenticated, tenant-checked signed download.
 * Server only.
 */
import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { copyFile as fsCopyFile, mkdir, readdir, readFile, stat, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { sql, sqlOne } from "@/lib/db";
import {
  MEDIA_MAX_BYTES,
  MEDIA_MAX_BYTES_DIRECT,
  MEDIA_PUBLIC_PATH,
  MEDIA_ROLES,
  MEDIA_TYPES,
  MODULES_WITH_ENTITY,
  assetIdFromUrl,
  formatBytes,
  mediaRole,
  type MediaKind,
  type MediaModule,
} from "@/lib/media-rules";
import { directUploadEnabled, readS3Config, storageKeyPrefix } from "./config";
import { localObjectPath, resolveStorageDriver } from "./object-store";

export type MediaVisibility = "public" | "private";

export type MediaAsset = {
  id: string;
  tenant_id: string;
  module: MediaModule;
  entity_type: string | null;
  entity_id: string | null;
  role: string;
  sort_order: number;
  storage_driver: "local" | "s3";
  bucket: string | null;
  object_key: string;
  thumbnail_key: string | null;
  original_filename: string | null;
  mime_type: string;
  file_size: number;
  width: number | null;
  height: number | null;
  visibility: MediaVisibility;
  status: "pending" | "ready" | "deleted" | "failed";
  uploaded_by: string | null;
  legacy_url: string | null;
  created_at: string;
  updated_at: string;
};

export type TenantRef = { id: string; slug: string };

export class MediaError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const PENDING_ENTITY = "_unassigned";

// ---------------------------------------------------------------------------
// Keys
// ---------------------------------------------------------------------------

function safeSegment(value: string, fallback: string) {
  const s = value
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
  return s || fallback;
}

function safeFileName(name: string) {
  const base = (name.split(/[\\/]/).pop() || "file").replace(/[^a-zA-Z0-9._-]+/g, "_").replace(/^\.+/, "");
  return base.slice(-100) || "file";
}

export function tenantPrefix(tenantSlug: string) {
  return `${storageKeyPrefix()}/tenants/${safeSegment(tenantSlug, "tenant")}/`;
}

/**
 * <prefix>/tenants/<slug>/<module>/<entity>/<folder>/<yyyymm>-<random>-<name>
 * Modules without entities (company, general) skip the entity segment.
 */
export function buildMediaKey(input: {
  tenantSlug: string;
  module: MediaModule;
  entityId?: string | null;
  folder: string;
  fileName: string;
}) {
  const parts = [tenantPrefix(input.tenantSlug).slice(0, -1), input.module];
  if (MODULES_WITH_ENTITY.has(input.module)) parts.push(safeSegment(input.entityId || PENDING_ENTITY, PENDING_ENTITY));
  for (const f of input.folder.split("/")) parts.push(safeSegment(f, "files"));
  const now = new Date();
  const stamp = `${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
  parts.push(`${stamp}-${randomBytes(10).toString("hex")}-${safeFileName(input.fileName)}`);
  return parts.join("/");
}

/** Rejects keys outside this tenant's prefix and any traversal attempt. */
export function assertTenantKey(key: string, tenantSlug: string) {
  if (
    !key ||
    key.includes("\0") ||
    key.includes("\\") ||
    key.split("/").some((p) => p === ".." || p === "." || p === "") ||
    !key.startsWith(tenantPrefix(tenantSlug))
  ) {
    throw new MediaError("storage_tenant_mismatch", 403);
  }
}

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

/** Identify a file from its first bytes. Never trust the name or the browser's type. */
export function sniffMime(buf: Buffer): string | null {
  if (buf.length < 4) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])))
    return "image/png";
  if (buf.length >= 12 && buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP")
    return "image/webp";
  if (buf.toString("ascii", 0, 5) === "%PDF-") return "application/pdf";
  if (buf[0] === 0 && buf[1] === 0 && buf[2] === 1 && buf[3] === 0) return "image/x-icon";
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) return "video/webm";
  if (buf.length >= 12 && buf.toString("ascii", 4, 8) === "ftyp") {
    return buf.toString("ascii", 8, 12).startsWith("qt") ? "video/quicktime" : "video/mp4";
  }
  return null;
}

function sameFamily(declared: string, actual: string) {
  if (declared === actual) return true;
  const ico = ["image/x-icon", "image/vnd.microsoft.icon"];
  return ico.includes(declared) && ico.includes(actual);
}

const KIND_HINT: Record<MediaKind, string> = {
  image: "Use a JPG, PNG or WebP image. iPhone HEIC photos need to be saved as JPG first.",
  logo: "Use a PNG or JPEG/JPG image for the logo.",
  icon: "Use a PNG or ICO icon.",
  video: "Use an MP4, WebM or MOV video.",
  document: "Use a PDF, JPG, PNG or WebP file.",
};

export function maxBytesFor(kind: MediaKind, direct = directUploadEnabled() && activeDriver() === "s3") {
  return (direct ? MEDIA_MAX_BYTES_DIRECT : MEDIA_MAX_BYTES)[kind];
}

/** Returns a user-facing error message, or null when the file is acceptable. */
export function validateFile(input: {
  module: string;
  role: string;
  mimeType: string;
  size: number;
  direct?: boolean;
}): string | null {
  const rule = mediaRole(input.module, input.role);
  if (!rule) return "This kind of file can't be uploaded here.";
  const types = MEDIA_TYPES[rule.kind];
  if (!(input.mimeType in types)) return KIND_HINT[rule.kind];
  if (!Number.isFinite(input.size) || input.size <= 0) return "The file is empty.";
  const max = maxBytesFor(rule.kind, input.direct);
  if (input.size > max) return `File must be under ${formatBytes(max)}.`;
  return null;
}

// ---------------------------------------------------------------------------
// Driver (S3-compatible bucket, or local disk for dev/tests)
// ---------------------------------------------------------------------------

function activeDriver(): "s3" | "local" {
  return resolveStorageDriver() === "s3" ? "s3" : "local";
}

const driver = {
  async put(d: "s3" | "local", key: string, body: Buffer, contentType: string) {
    if (d === "s3") {
      const { putObjectBytes } = await import("./s3-ops");
      return putObjectBytes({ key, body, contentType });
    }
    const full = localObjectPath(key);
    await mkdir(path.dirname(full), { recursive: true });
    await writeFile(full, body);
  },
  async get(d: "s3" | "local", key: string, range?: string): Promise<Buffer> {
    if (d === "s3") {
      const { getObjectBytes } = await import("./s3-ops");
      return getObjectBytes(key, range);
    }
    const buf = await readFile(localObjectPath(key));
    const m = range ? /^bytes=(\d+)-(\d+)$/.exec(range) : null;
    return m ? buf.subarray(Number(m[1]), Number(m[2]) + 1) : buf;
  },
  async head(d: "s3" | "local", key: string) {
    if (d === "s3") {
      const { headObject } = await import("./s3-ops");
      return headObject(key);
    }
    try {
      const s = await stat(localObjectPath(key));
      return { size: s.size, contentType: undefined as string | undefined };
    } catch {
      return null;
    }
  },
  async remove(d: "s3" | "local", keys: string[]) {
    const list = keys.filter(Boolean);
    if (!list.length) return;
    if (d === "s3") {
      const { deleteObjects } = await import("./s3-ops");
      return deleteObjects(list);
    }
    for (const k of list) await unlink(localObjectPath(k)).catch(() => undefined);
  },
  async copy(d: "s3" | "local", from: string, to: string) {
    if (d === "s3") {
      const { copyObject } = await import("./s3-ops");
      return copyObject(from, to);
    }
    const dest = localObjectPath(to);
    await mkdir(path.dirname(dest), { recursive: true });
    await fsCopyFile(localObjectPath(from), dest);
  },
  async list(d: "s3" | "local", prefix: string, limit: number) {
    if (d === "s3") {
      const { listObjects } = await import("./s3-ops");
      return listObjects(prefix, limit);
    }
    const root = path.dirname(localObjectPath(`${prefix}x`));
    const rootKey = prefix.slice(0, prefix.lastIndexOf("/") + 1);
    const out: { key: string; size: number }[] = [];
    async function walk(dir: string, rel: string) {
      const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);
      for (const e of entries) {
        if (out.length >= limit) return;
        const k = `${rel}${e.name}`;
        if (e.isDirectory()) await walk(path.join(dir, e.name), `${k}/`);
        else if (k.startsWith(prefix)) out.push({ key: k, size: (await stat(path.join(dir, e.name))).size });
      }
    }
    await walk(root, rootKey);
    return out;
  },
};

// ---------------------------------------------------------------------------
// Thumbnails
// ---------------------------------------------------------------------------

/** 480px-wide WebP preview plus original dimensions. Null if sharp isn't available or the image can't be read. */
export async function generateThumbnail(
  body: Buffer,
  width = 480,
): Promise<{ thumb: Buffer; width: number | null; height: number | null } | null> {
  try {
    const sharp = (await import("sharp")).default;
    const img = sharp(body, { failOn: "error", limitInputPixels: 60_000_000 }).rotate();
    const meta = await img.metadata();
    const thumb = await img.clone().resize({ width, withoutEnlargement: true }).webp({ quality: 72 }).toBuffer();
    const swap = (meta.orientation ?? 1) >= 5;
    return {
      thumb,
      width: (swap ? meta.height : meta.width) ?? null,
      height: (swap ? meta.width : meta.height) ?? null,
    };
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Records
// ---------------------------------------------------------------------------

export function publicUrl(asset: Pick<MediaAsset, "id" | "original_filename" | "object_key">) {
  const name = safeFileName(asset.original_filename || asset.object_key.split("/").pop() || "file");
  return `${MEDIA_PUBLIC_PATH}${asset.id}/${encodeURIComponent(name)}`;
}

export function toClientAsset(a: MediaAsset) {
  return {
    id: a.id,
    url: a.visibility === "public" ? publicUrl(a) : `/api/media/${a.id}/download`,
    thumbnail_url: a.thumbnail_key ? `${publicUrl(a)}?v=thumb` : null,
    module: a.module,
    role: a.role,
    entity_id: a.entity_id,
    sort_order: a.sort_order,
    name: a.original_filename,
    mime_type: a.mime_type,
    size: Number(a.file_size),
    width: a.width,
    height: a.height,
    visibility: a.visibility,
    status: a.status,
  };
}

export async function getFileMetadata(tenantId: string, assetId: string): Promise<MediaAsset | null> {
  if (!UUID.test(assetId)) return null;
  return sqlOne<MediaAsset>(
    `select * from media_assets where id=$1 and tenant_id=$2 and status <> 'deleted'`,
    [assetId, tenantId],
  );
}

/** Lookup for the public route (no session): only ready, public, non-deleted rows. */
export async function getPublicAsset(assetId: string): Promise<MediaAsset | null> {
  if (!UUID.test(assetId)) return null;
  return sqlOne<MediaAsset>(
    `select * from media_assets where id=$1 and status='ready' and visibility='public'`,
    [assetId],
  );
}

export async function listTenantFiles(
  tenantId: string,
  filter: { module?: MediaModule; entityType?: string; entityId?: string; role?: string; limit?: number } = {},
): Promise<MediaAsset[]> {
  return sql<MediaAsset>(
    `select * from media_assets
      where tenant_id=$1 and status='ready'
        and ($2::text is null or module=$2)
        and ($3::text is null or entity_type=$3)
        and ($4::text is null or entity_id=$4)
        and ($5::text is null or role=$5)
      order by module, entity_id, role, sort_order, created_at
      limit $6`,
    [
      tenantId,
      filter.module ?? null,
      filter.entityType ?? null,
      filter.entityId ?? null,
      filter.role ?? null,
      Math.min(Math.max(filter.limit ?? 500, 1), 5000),
    ],
  );
}

/** Raw object listing under the tenant prefix (for audits / the migration utility). */
export async function listTenantObjects(tenant: TenantRef, subPrefix = "", limit = 1000) {
  const prefix = `${tenantPrefix(tenant.slug)}${subPrefix.replace(/^\/+/, "")}`;
  assertTenantKey(`${prefix}x`, tenant.slug);
  return driver.list(activeDriver(), prefix, limit);
}

type Target = {
  module: MediaModule;
  role: string;
  entityType?: string | null;
  entityId?: string | null;
};

function resolveTarget(t: Target) {
  const rule = mediaRole(t.module, t.role);
  if (!rule) throw new MediaError("This kind of file can't be uploaded here.");
  if (t.entityId && !/^[a-zA-Z0-9_-]{1,64}$/.test(t.entityId)) throw new MediaError("invalid_entity");
  return rule;
}

/** Throws a 404-style error unless entityId belongs to the tenant (for modules with real tables). */
export async function assertEntityBelongsToTenant(tenantId: string, module: MediaModule, entityId?: string | null) {
  if (!entityId || entityId === PENDING_ENTITY) return;
  const table: Partial<Record<MediaModule, string>> = {
    properties: "listings",
    campaigns: "campaigns",
  };
  if (module === "microsites") {
    if (entityId === "main") return;
    const row = await sqlOne(`select 1 from brands where id::text=$1 and account_id=$2`, [entityId, tenantId]);
    if (!row) throw new MediaError("not_found", 404);
    return;
  }
  if (module === "users" || module === "agents") {
    const row = await sqlOne(`select 1 from users where id::text=$1 and account_id=$2`, [entityId, tenantId]).catch(
      () => null,
    );
    if (!row) throw new MediaError("not_found", 404);
    return;
  }
  const t = table[module];
  if (!t) return;
  if (!UUID.test(entityId)) throw new MediaError("not_found", 404);
  const row = await sqlOne(`select 1 from ${t} where id=$1 and account_id=$2`, [entityId, tenantId]).catch(() => null);
  if (!row) throw new MediaError("not_found", 404);
}

// ---------------------------------------------------------------------------
// Upload: server-side (bytes in hand)
// ---------------------------------------------------------------------------

export async function uploadFile(input: {
  tenant: TenantRef;
  target: Target;
  fileName: string;
  body: Buffer;
  uploadedBy?: string | null;
  sortOrder?: number;
  legacyUrl?: string | null;
}): Promise<MediaAsset> {
  const rule = resolveTarget(input.target);
  const actual = sniffMime(input.body);
  const problem = validateFile({
    module: input.target.module,
    role: input.target.role,
    mimeType: actual || "unknown",
    size: input.body.byteLength,
    direct: Boolean(input.legacyUrl), // migrations may carry files larger than the browser path allows
  });
  if (problem) throw new MediaError(problem);
  const mime = actual as string;
  const ext = MEDIA_TYPES[rule.kind][mime];
  const base = safeFileName(input.fileName).replace(/\.[^.]+$/, "").slice(0, 60) || rule.kind;
  const fileName = `${base}.${ext}`;
  const d = activeDriver();
  const key = buildMediaKey({
    tenantSlug: input.tenant.slug,
    module: input.target.module,
    entityId: input.target.entityId,
    folder: rule.folder,
    fileName,
  });
  assertTenantKey(key, input.tenant.slug);

  await driver.put(d, key, input.body, mime);
  let thumbKey: string | null = null;
  let width: number | null = null;
  let height: number | null = null;
  if (mime.startsWith("image/") && mime !== "image/x-icon") {
    const t = await generateThumbnail(input.body);
    if (t) {
      width = t.width;
      height = t.height;
      thumbKey = `${key}.thumb.webp`;
      await driver.put(d, thumbKey, t.thumb, "image/webp").catch(() => {
        thumbKey = null;
      });
    }
  }
  const row = await sqlOne<MediaAsset>(
    `insert into media_assets (tenant_id, module, entity_type, entity_id, role, sort_order, storage_driver, bucket,
        object_key, thumbnail_key, original_filename, mime_type, file_size, width, height, checksum_sha256,
        visibility, status, uploaded_by, legacy_url)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,'ready',$18,$19)
     returning *`,
    [
      input.tenant.id,
      input.target.module,
      input.target.entityType ?? null,
      input.target.entityId ?? null,
      input.target.role,
      input.sortOrder ?? 0,
      d,
      d === "s3" ? readS3Config()?.bucket ?? null : null,
      key,
      thumbKey,
      fileName,
      mime,
      input.body.byteLength,
      width,
      height,
      createHash("sha256").update(input.body).digest("hex"),
      rule.visibility,
      input.uploadedBy ?? null,
      input.legacyUrl ?? null,
    ],
  );
  if (!row) throw new MediaError("upload_failed", 500);
  return row;
}

export async function uploadMultipleFiles(
  items: Parameters<typeof uploadFile>[0][],
): Promise<{ ok: MediaAsset[]; failed: { fileName: string; error: string }[] }> {
  const ok: MediaAsset[] = [];
  const failed: { fileName: string; error: string }[] = [];
  for (const item of items) {
    try {
      ok.push(await uploadFile(item));
    } catch (error) {
      failed.push({ fileName: item.fileName, error: error instanceof Error ? error.message : "upload_failed" });
    }
  }
  return { ok, failed };
}

// ---------------------------------------------------------------------------
// Upload: browser (presigned PUT straight to the bucket, or PUT through the app)
// ---------------------------------------------------------------------------

export const UPLOAD_URL_TTL_SECONDS = 15 * 60;

export async function getSignedUploadUrl(input: {
  tenant: TenantRef;
  target: Target;
  fileName: string;
  mimeType: string;
  size: number;
  uploadedBy?: string | null;
  sortOrder?: number;
}): Promise<{
  asset: MediaAsset;
  upload: { method: "PUT"; url: string; headers: Record<string, string>; mode: "direct" | "server"; expires_at: string };
}> {
  const rule = resolveTarget(input.target);
  const d = activeDriver();
  const direct = d === "s3" && directUploadEnabled();
  const mimeType = input.mimeType === "image/vnd.microsoft.icon" ? "image/x-icon" : input.mimeType;
  const problem = validateFile({ ...input.target, mimeType, size: input.size, direct });
  if (problem) throw new MediaError(problem);
  const ext = MEDIA_TYPES[rule.kind][mimeType];
  const base = safeFileName(input.fileName).replace(/\.[^.]+$/, "").slice(0, 60) || rule.kind;
  const fileName = `${base}.${ext}`;
  const key = buildMediaKey({
    tenantSlug: input.tenant.slug,
    module: input.target.module,
    entityId: input.target.entityId,
    folder: rule.folder,
    fileName,
  });
  assertTenantKey(key, input.tenant.slug);
  const asset = await sqlOne<MediaAsset>(
    `insert into media_assets (tenant_id, module, entity_type, entity_id, role, sort_order, storage_driver, bucket,
        object_key, original_filename, mime_type, file_size, visibility, status, uploaded_by)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,'pending',$14)
     returning *`,
    [
      input.tenant.id,
      input.target.module,
      input.target.entityType ?? null,
      input.target.entityId ?? null,
      input.target.role,
      input.sortOrder ?? 0,
      d,
      d === "s3" ? readS3Config()?.bucket ?? null : null,
      key,
      fileName,
      mimeType,
      input.size,
      rule.visibility,
      input.uploadedBy ?? null,
    ],
  );
  if (!asset) throw new MediaError("upload_failed", 500);
  const expires = new Date(Date.now() + UPLOAD_URL_TTL_SECONDS * 1000).toISOString();
  if (direct) {
    const { presignPut } = await import("./s3-ops");
    const url = await presignPut({ key, contentType: mimeType, expiresIn: UPLOAD_URL_TTL_SECONDS });
    return {
      asset,
      upload: { method: "PUT", url, headers: { "Content-Type": mimeType }, mode: "direct", expires_at: expires },
    };
  }
  return {
    asset,
    upload: {
      method: "PUT",
      url: `/api/media/uploads/${asset.id}`,
      headers: { "Content-Type": mimeType },
      mode: "server",
      expires_at: expires,
    },
  };
}

async function loadPending(tenantId: string, assetId: string) {
  if (!UUID.test(assetId)) throw new MediaError("not_found", 404);
  const a = await sqlOne<MediaAsset & { created_at: string }>(
    `select * from media_assets where id=$1 and tenant_id=$2`,
    [assetId, tenantId],
  );
  if (!a) throw new MediaError("not_found", 404);
  if (a.status !== "pending") throw new MediaError("This upload is already finished.", 409);
  if (Date.parse(a.created_at) + UPLOAD_URL_TTL_SECONDS * 1000 < Date.now()) {
    await sql(`update media_assets set status='failed', updated_at=now() where id=$1`, [a.id]);
    throw new MediaError("The upload link expired. Try again.", 410);
  }
  return a;
}

/** Server-mode body for a pending upload (PUT /api/media/uploads/:id). */
export async function receiveUploadBody(tenant: TenantRef, assetId: string, body: Buffer) {
  const a = await loadPending(tenant.id, assetId);
  assertTenantKey(a.object_key, tenant.slug);
  if (body.byteLength !== Number(a.file_size)) {
    throw new MediaError("The upload was cut off. Try again.");
  }
  const actual = sniffMime(body);
  if (!actual || !sameFamily(a.mime_type, actual)) {
    const rule = mediaRole(a.module, a.role);
    throw new MediaError(rule ? KIND_HINT[rule.kind] : "Unsupported file.");
  }
  await driver.put(a.storage_driver, a.object_key, body, a.mime_type);
  return completeUpload(tenant, assetId, body);
}

/**
 * Finish an upload: confirm the object exists with the declared size, check its real type
 * from the first bytes, record dimensions and make a thumbnail. Bad files are deleted.
 */
export async function completeUpload(tenant: TenantRef, assetId: string, bodyInHand?: Buffer): Promise<MediaAsset> {
  const a = await loadPending(tenant.id, assetId);
  assertTenantKey(a.object_key, tenant.slug);
  const head = await driver.head(a.storage_driver, a.object_key);
  if (!head) throw new MediaError("The file didn't arrive. Try again.", 409);
  const fail = async (msg: string) => {
    await driver.remove(a.storage_driver, [a.object_key]).catch(() => undefined);
    await sql(`update media_assets set status='failed', updated_at=now() where id=$1`, [a.id]);
    throw new MediaError(msg);
  };
  if (head.size !== Number(a.file_size)) await fail("The upload was cut off. Try again.");

  const isImage = a.mime_type.startsWith("image/") && a.mime_type !== "image/x-icon";
  const body = bodyInHand ?? (isImage ? await driver.get(a.storage_driver, a.object_key) : await driver.get(a.storage_driver, a.object_key, "bytes=0-63"));
  const actual = sniffMime(body);
  if (!actual || !sameFamily(a.mime_type, actual)) {
    const rule = mediaRole(a.module, a.role);
    await fail(rule ? KIND_HINT[rule.kind] : "Unsupported file.");
  }

  let thumbKey: string | null = null;
  let width: number | null = null;
  let height: number | null = null;
  if (isImage) {
    const t = await generateThumbnail(body);
    if (t) {
      width = t.width;
      height = t.height;
      thumbKey = `${a.object_key}.thumb.webp`;
      await driver.put(a.storage_driver, thumbKey, t.thumb, "image/webp").catch(() => {
        thumbKey = null;
      });
    }
  }
  const row = await sqlOne<MediaAsset>(
    `update media_assets set status='ready', thumbnail_key=$3, width=$4, height=$5,
        checksum_sha256=$6, updated_at=now()
      where id=$1 and tenant_id=$2 returning *`,
    [
      a.id,
      tenant.id,
      thumbKey,
      width,
      height,
      isImage || bodyInHand ? createHash("sha256").update(body).digest("hex") : null,
    ],
  );
  return row as MediaAsset;
}

// ---------------------------------------------------------------------------
// Download / delete / copy / move
// ---------------------------------------------------------------------------

export const DOWNLOAD_URL_TTL_SECONDS = 5 * 60;
export const PUBLIC_URL_TTL_SECONDS = 60 * 60;

/** Signed URL for a tenant's file (private or public). Always tenant-checked. */
export async function getSignedDownloadUrl(
  tenantId: string,
  assetId: string,
  opts: { expiresInSeconds?: number; inline?: boolean; thumb?: boolean } = {},
): Promise<{ url: string; expires_at: string }> {
  const a = await getFileMetadata(tenantId, assetId);
  if (!a || a.status !== "ready") throw new MediaError("not_found", 404);
  return signAsset(a, opts);
}

export async function signAsset(
  a: MediaAsset,
  opts: { expiresInSeconds?: number; inline?: boolean; thumb?: boolean } = {},
): Promise<{ url: string; expires_at: string }> {
  const ttl = Math.min(Math.max(opts.expiresInSeconds ?? DOWNLOAD_URL_TTL_SECONDS, 30), 7 * 24 * 3600);
  const key = opts.thumb && a.thumbnail_key ? a.thumbnail_key : a.object_key;
  const name = (a.original_filename || "file").replace(/["\\\r\n]/g, "");
  if (a.storage_driver === "s3") {
    const { presignGet } = await import("./s3-ops");
    const url = await presignGet({
      key,
      expiresIn: ttl,
      contentType: opts.thumb && a.thumbnail_key ? "image/webp" : a.mime_type,
      disposition: `${opts.inline ? "inline" : "attachment"}; filename="${name}"`,
    });
    return { url, expires_at: new Date(Date.now() + ttl * 1000).toISOString() };
  }
  const exp = Math.floor(Date.now() / 1000) + ttl;
  const variant = opts.thumb && a.thumbnail_key ? "thumb" : "file";
  const disp = opts.inline ? "inline" : "attachment";
  const sig = localSignature(a.id, exp, variant, disp);
  return {
    url: `/media/raw/${a.id}?v=${variant}&d=${disp}&exp=${exp}&sig=${sig}`,
    expires_at: new Date(exp * 1000).toISOString(),
  };
}

function signingSecret() {
  return (
    process.env.OBJECT_STORAGE_SIGNING_SECRET?.trim() ||
    process.env.PORTAL_CREDENTIALS_KEY?.trim() ||
    process.env.AUTH_SESSION_SECRET?.trim() ||
    "local-object-storage-signing"
  );
}

function localSignature(assetId: string, exp: number, variant: string, disp: string) {
  return createHmac("sha256", signingSecret()).update(`media:${assetId}:${exp}:${variant}:${disp}`).digest("hex");
}

/** Verify a local-driver signed URL (the S3 driver uses real presigned URLs instead). */
export function verifyLocalSignature(assetId: string, exp: number, variant: string, disp: string, sig: string) {
  if (!Number.isFinite(exp) || exp * 1000 < Date.now()) return false;
  const expected = Buffer.from(localSignature(assetId, exp, variant, disp), "hex");
  const given = Buffer.from(/^[0-9a-f]+$/i.test(sig) ? sig : "", "hex");
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/** Read bytes (used by the local-driver delivery route and the migration utility). */
export async function readAssetBytes(a: MediaAsset, thumb = false) {
  return driver.get(a.storage_driver, thumb && a.thumbnail_key ? a.thumbnail_key : a.object_key);
}

export async function deleteFile(tenantId: string, assetId: string): Promise<boolean> {
  const a = await getFileMetadata(tenantId, assetId);
  if (!a) return false;
  await sql(`update media_assets set status='deleted', deleted_at=now(), updated_at=now() where id=$1 and tenant_id=$2`, [
    a.id,
    tenantId,
  ]);
  try {
    await driver.remove(a.storage_driver, [a.object_key, a.thumbnail_key || ""]);
  } catch (error) {
    // Row stays "deleted" (no longer served); the object can be cleaned up later.
    console.error("[media] delete object failed", a.id, error instanceof Error ? error.message : error);
  }
  return true;
}

export async function deleteMultipleFiles(tenantId: string, assetIds: string[]) {
  let deleted = 0;
  for (const id of assetIds) if (await deleteFile(tenantId, id)) deleted += 1;
  return deleted;
}

/** Copy a file to another entity/role (new asset row, new object). */
export async function copyFile(tenant: TenantRef, assetId: string, target: Target): Promise<MediaAsset> {
  const a = await getFileMetadata(tenant.id, assetId);
  if (!a || a.status !== "ready") throw new MediaError("not_found", 404);
  const rule = resolveTarget(target);
  const key = buildMediaKey({
    tenantSlug: tenant.slug,
    module: target.module,
    entityId: target.entityId,
    folder: rule.folder,
    fileName: a.original_filename || "file",
  });
  assertTenantKey(key, tenant.slug);
  await driver.copy(a.storage_driver, a.object_key, key);
  const thumbKey = a.thumbnail_key ? `${key}.thumb.webp` : null;
  if (a.thumbnail_key && thumbKey) await driver.copy(a.storage_driver, a.thumbnail_key, thumbKey).catch(() => undefined);
  const row = await sqlOne<MediaAsset>(
    `insert into media_assets (tenant_id, module, entity_type, entity_id, role, sort_order, storage_driver, bucket,
        object_key, thumbnail_key, original_filename, mime_type, file_size, width, height, checksum_sha256,
        visibility, status, uploaded_by)
     select tenant_id, $3, $4, $5, $6, sort_order, storage_driver, bucket, $7, $8, original_filename, mime_type,
        file_size, width, height, checksum_sha256, $9, 'ready', uploaded_by
       from media_assets where id=$1 and tenant_id=$2
     returning *`,
    [a.id, tenant.id, target.module, target.entityType ?? null, target.entityId ?? null, target.role, key, thumbKey, rule.visibility],
  );
  return row as MediaAsset;
}

/**
 * Move a file to its final entity folder (e.g. a photo uploaded before the property was saved).
 * The asset id, and therefore its public URL, stays the same.
 */
export async function moveFile(tenant: TenantRef, assetId: string, target: Target): Promise<MediaAsset> {
  const a = await getFileMetadata(tenant.id, assetId);
  if (!a || a.status !== "ready") throw new MediaError("not_found", 404);
  const rule = resolveTarget(target);
  const key = buildMediaKey({
    tenantSlug: tenant.slug,
    module: target.module,
    entityId: target.entityId,
    folder: rule.folder,
    fileName: a.original_filename || "file",
  });
  assertTenantKey(key, tenant.slug);
  await driver.copy(a.storage_driver, a.object_key, key);
  let thumbKey: string | null = null;
  if (a.thumbnail_key) {
    thumbKey = `${key}.thumb.webp`;
    await driver.copy(a.storage_driver, a.thumbnail_key, thumbKey).catch(() => {
      thumbKey = null;
    });
  }
  const row = await sqlOne<MediaAsset>(
    `update media_assets set module=$3, entity_type=$4, entity_id=$5, role=$6, object_key=$7, thumbnail_key=$8,
        visibility=$9, updated_at=now()
      where id=$1 and tenant_id=$2 returning *`,
    [a.id, tenant.id, target.module, target.entityType ?? null, target.entityId ?? null, target.role, key, thumbKey, rule.visibility],
  );
  await driver.remove(a.storage_driver, [a.object_key, a.thumbnail_key || ""]).catch(() => undefined);
  return row as MediaAsset;
}

// ---------------------------------------------------------------------------
// Entity sync: called when a property / microsite is saved
// ---------------------------------------------------------------------------

export type SyncItem = { url: string; role: string };

/**
 * Link uploaded files to an entity after it is saved.
 * - Stored-media URLs (/media/a/<id>/…) must belong to this tenant; others are dropped from the result.
 * - Files still in the "_unassigned" folder are moved under the entity.
 * - Order is the order of `items` (first gallery photo = cover).
 * - Files previously linked to this entity for the given roles but no longer listed are deleted.
 * External links (https://…) pass through untouched.
 */
export async function syncEntityMedia(input: {
  tenant: TenantRef;
  module: MediaModule;
  entityType: string;
  entityId: string;
  roles: string[];
  items: SyncItem[];
}): Promise<{ allowedUrls: Set<string>; removed: number }> {
  const allowedUrls = new Set<string>();
  const keep = new Set<string>();
  const ids = [...new Set(input.items.map((i) => assetIdFromUrl(i.url)).filter(Boolean) as string[])];
  const rows = ids.length
    ? await sql<MediaAsset>(
        `select * from media_assets where tenant_id=$1 and id = any($2::uuid[]) and status='ready'`,
        [input.tenant.id, ids],
      )
    : [];
  const byId = new Map(rows.map((r) => [r.id, r]));
  const order = new Map<string, number>();
  for (const item of input.items) {
    const id = assetIdFromUrl(item.url);
    if (!id) {
      if (/^https?:\/\//i.test(item.url) || item.url.startsWith("/media/listings/")) allowedUrls.add(item.url);
      continue;
    }
    const a = byId.get(id);
    if (!a) continue; // another tenant's file, deleted, or unknown: never link it
    if (a.entity_id && a.entity_id !== PENDING_ENTITY && !(a.entity_type === input.entityType && a.entity_id === input.entityId)) {
      // Already belongs to another entity of this tenant: link a copy instead of stealing it.
      continue;
    }
    allowedUrls.add(item.url);
    keep.add(id);
    const n = (order.get(item.role) ?? 0) + 1;
    order.set(item.role, n);
    const rule = mediaRole(input.module, item.role);
    const expectedPrefix = rule
      ? `${tenantPrefix(input.tenant.slug)}${input.module}/${safeSegment(input.entityId, PENDING_ENTITY)}/${rule.folder
          .split("/")
          .map((f) => safeSegment(f, "files"))
          .join("/")}/`
      : "";
    // Move when the file is still unassigned, or sits in another entity/role folder (e.g. new cover photo).
    const needsMove = Boolean(rule) && !a.object_key.startsWith(expectedPrefix);
    if (needsMove) {
      try {
        await moveFile(input.tenant, a.id, {
          module: input.module,
          role: item.role,
          entityType: input.entityType,
          entityId: input.entityId,
        });
      } catch (error) {
        console.error("[media] move failed", a.id, error instanceof Error ? error.message : error);
      }
    }
    await sql(
      `update media_assets set entity_type=$3, entity_id=$4, role=$5, sort_order=$6, updated_at=now()
        where id=$1 and tenant_id=$2`,
      [a.id, input.tenant.id, input.entityType, input.entityId, mediaRole(input.module, item.role) ? item.role : a.role, n - 1],
    );
  }

  const stale = await sql<{ id: string }>(
    `select id from media_assets
      where tenant_id=$1 and module=$2 and entity_type=$3 and entity_id=$4 and role = any($5::text[])
        and status='ready' and not (id = any($6::uuid[]))`,
    [input.tenant.id, input.module, input.entityType, input.entityId, input.roles, [...keep]],
  );
  const removed = await deleteMultipleFiles(
    input.tenant.id,
    stale.map((s) => s.id),
  );
  return { allowedUrls, removed };
}

/** Delete every file of an entity (e.g. when a property is deleted). */
export async function deleteEntityMedia(tenantId: string, module: MediaModule, entityType: string, entityId: string) {
  const rows = await sql<{ id: string }>(
    `select id from media_assets where tenant_id=$1 and module=$2 and entity_type=$3 and entity_id=$4 and status <> 'deleted'`,
    [tenantId, module, entityType, entityId],
  );
  return deleteMultipleFiles(
    tenantId,
    rows.map((r) => r.id),
  );
}

/** Remove uploads that never finished or were never attached to anything (run daily). */
export async function purgeAbandonedUploads(olderThanHours = 24) {
  const rows = await sql<MediaAsset>(
    `select * from media_assets
      where created_at < now() - ($1 || ' hours')::interval
        and (status in ('pending','failed') or (status='ready' and entity_id = $2))`,
    [String(olderThanHours), PENDING_ENTITY],
  );
  for (const a of rows) {
    await driver.remove(a.storage_driver, [a.object_key, a.thumbnail_key || ""]).catch(() => undefined);
    await sql(`update media_assets set status='deleted', deleted_at=now(), updated_at=now() where id=$1`, [a.id]);
  }
  return rows.length;
}

// ---------------------------------------------------------------------------
// Usage and cost
// ---------------------------------------------------------------------------

/** Railway bucket storage price (USD per GB-month); API calls and bucket egress are free there. */
export const STORAGE_USD_PER_GB_MONTH = Number(process.env.OBJECT_STORAGE_USD_PER_GB_MONTH || 0.015);

export async function storageUsage(tenantId?: string) {
  const rows = await sql<{ tenant_id: string; slug: string; module: string; files: string; bytes: string }>(
    `select m.tenant_id, a.slug, m.module, count(*)::text as files,
            coalesce(sum(m.file_size),0)::text as bytes
       from media_assets m join accounts a on a.id = m.tenant_id
      where m.status='ready' and ($1::uuid is null or m.tenant_id=$1)
      group by m.tenant_id, a.slug, m.module
      order by a.slug, m.module`,
    [tenantId ?? null],
  );
  const items = rows.map((r) => {
    const bytes = Number(r.bytes);
    return {
      tenant_id: r.tenant_id,
      tenant_slug: r.slug,
      module: r.module,
      files: Number(r.files),
      bytes,
      est_usd_per_month: Number(((bytes / 1024 ** 3) * STORAGE_USD_PER_GB_MONTH).toFixed(4)),
    };
  });
  const totalBytes = items.reduce((s, i) => s + i.bytes, 0);
  return {
    items,
    total: {
      files: items.reduce((s, i) => s + i.files, 0),
      bytes: totalBytes,
      est_usd_per_month: Number(((totalBytes / 1024 ** 3) * STORAGE_USD_PER_GB_MONTH).toFixed(4)),
    },
    price_usd_per_gb_month: STORAGE_USD_PER_GB_MONTH,
  };
}

export { MEDIA_ROLES, randomUUID as newId };
