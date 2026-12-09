/**
 * Object storage configuration (server only). Reads env once per call so tests can
 * switch drivers. Never logs or returns secrets.
 *
 * Preferred (Railway bucket / any S3-compatible provider):
 *   OBJECT_STORAGE_ENDPOINT, OBJECT_STORAGE_REGION, OBJECT_STORAGE_BUCKET,
 *   OBJECT_STORAGE_ACCESS_KEY_ID, OBJECT_STORAGE_SECRET_ACCESS_KEY
 * Optional:
 *   OBJECT_STORAGE_DRIVER=s3|local   (auto: s3 when bucket + keys are set)
 *   OBJECT_STORAGE_FORCE_PATH_STYLE=1 (older Railway buckets need path-style URLs)
 *   OBJECT_STORAGE_DIRECT_UPLOAD=1   (browser PUTs straight to the bucket; needs bucket CORS)
 *   OBJECT_STORAGE_KEY_PREFIX         (default "sambhaal")
 * Legacy names still work: S3_BUCKET, S3_ENDPOINT, S3_REGION, S3_FORCE_PATH_STYLE,
 *   AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, S3_SSE.
 */
import type { S3Client } from "@aws-sdk/client-s3";

export type S3Config = {
  bucket: string;
  region: string;
  endpoint?: string;
  forcePathStyle: boolean;
  accessKeyId?: string;
  secretAccessKey?: string;
  sse?: string;
};

function env(...names: string[]) {
  for (const n of names) {
    const v = process.env[n]?.trim();
    if (v) return v;
  }
  return undefined;
}

export function readS3Config(): S3Config | null {
  const bucket = env("OBJECT_STORAGE_BUCKET", "S3_BUCKET");
  if (!bucket) return null;
  const region = env("OBJECT_STORAGE_REGION", "S3_REGION", "AWS_REGION") || "auto";
  return {
    bucket,
    // AWS SDK rejects "auto" for real AWS but S3-compatible providers (Railway/Tigris, R2) expect it.
    region,
    endpoint: env("OBJECT_STORAGE_ENDPOINT", "S3_ENDPOINT"),
    forcePathStyle: (env("OBJECT_STORAGE_FORCE_PATH_STYLE", "S3_FORCE_PATH_STYLE") || "0") === "1",
    accessKeyId: env("OBJECT_STORAGE_ACCESS_KEY_ID", "AWS_ACCESS_KEY_ID"),
    secretAccessKey: env("OBJECT_STORAGE_SECRET_ACCESS_KEY", "AWS_SECRET_ACCESS_KEY"),
    sse: env("OBJECT_STORAGE_SSE", "S3_SSE"),
  };
}

export function s3Configured(): boolean {
  const c = readS3Config();
  return Boolean(c && ((c.accessKeyId && c.secretAccessKey) || process.env.AWS_PROFILE?.trim()));
}

export function directUploadEnabled(): boolean {
  return process.env.OBJECT_STORAGE_DIRECT_UPLOAD?.trim() === "1";
}

export function storageKeyPrefix(): string {
  const p = (process.env.OBJECT_STORAGE_KEY_PREFIX?.trim() || "sambhaal").replace(/[^a-z0-9_-]/gi, "");
  return p || "sambhaal";
}

type G = typeof globalThis & { __sambhaalS3?: { sig: string; client: S3Client } };

/** One S3Client per config (connection reuse). Tests can inject a client via setS3ClientForTests. */
export async function getS3(): Promise<{ client: S3Client; config: S3Config }> {
  const config = readS3Config();
  if (!config) throw new Error("object_storage_not_configured");
  const g = globalThis as G;
  const sig = [config.bucket, config.region, config.endpoint, config.forcePathStyle, config.accessKeyId].join("|");
  if (g.__sambhaalS3 && (g.__sambhaalS3.sig === sig || g.__sambhaalS3.sig === "test")) {
    return { client: g.__sambhaalS3.client, config };
  }
  const { S3Client } = await import("@aws-sdk/client-s3");
  const client = new S3Client({
    region: config.region,
    endpoint: config.endpoint,
    forcePathStyle: config.forcePathStyle,
    credentials:
      config.accessKeyId && config.secretAccessKey
        ? { accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey }
        : undefined,
    // Railway/Tigris and R2 reject the newer default CRC32 checksum headers on presigned PUTs.
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });
  g.__sambhaalS3 = { sig, client };
  return { client, config };
}

/** Test hook: use a mocked S3Client (aws-sdk-client-mock) for every call. */
export function setS3ClientForTests(client: S3Client | null) {
  const g = globalThis as G;
  g.__sambhaalS3 = client ? { sig: "test", client } : undefined;
}
