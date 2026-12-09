/**
 * Thin, typed wrappers over AWS SDK v3 for the configured S3-compatible bucket.
 * Server only. Every function takes a full object key; tenant checks happen in callers.
 */
import type { ServerSideEncryption } from "@aws-sdk/client-s3";
import { getS3 } from "./config";

/** Above this size uploads from the server use S3 multipart upload. */
export const MULTIPART_THRESHOLD = 16 * 1024 * 1024;
const PART_SIZE = 8 * 1024 * 1024;

export class StorageUnavailableError extends Error {
  constructor(cause?: unknown) {
    super("storage_unavailable");
    this.name = "StorageUnavailableError";
    if (cause instanceof Error) this.cause = cause;
  }
}

function isNotFound(error: unknown) {
  const e = error as { name?: string; $metadata?: { httpStatusCode?: number } };
  return e?.name === "NoSuchKey" || e?.name === "NotFound" || e?.$metadata?.httpStatusCode === 404;
}

/** Map network/5xx/credential failures to one error the API turns into a friendly 503. */
async function guard<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    if (isNotFound(error)) throw Object.assign(new Error("storage_not_found"), { code: "not_found" });
    const e = error as { $metadata?: { httpStatusCode?: number }; name?: string; code?: string };
    const status = e?.$metadata?.httpStatusCode;
    if (
      !status ||
      status >= 500 ||
      status === 403 ||
      e?.name === "TimeoutError" ||
      e?.code === "ECONNREFUSED" ||
      e?.code === "ENOTFOUND"
    ) {
      throw new StorageUnavailableError(error);
    }
    throw error;
  }
}

export async function putObjectBytes(input: {
  key: string;
  body: Buffer;
  contentType: string;
  cacheControl?: string;
}) {
  const { client, config } = await getS3();
  const sse = (config.sse || undefined) as ServerSideEncryption | undefined;
  const mod = await import("@aws-sdk/client-s3");
  if (input.body.byteLength <= MULTIPART_THRESHOLD) {
    await guard(() =>
      client.send(
        new mod.PutObjectCommand({
          Bucket: config.bucket,
          Key: input.key,
          Body: input.body,
          ContentType: input.contentType,
          CacheControl: input.cacheControl,
          ServerSideEncryption: sse,
        }),
      ),
    );
    return;
  }
  const created = await guard(() =>
    client.send(
      new mod.CreateMultipartUploadCommand({
        Bucket: config.bucket,
        Key: input.key,
        ContentType: input.contentType,
        CacheControl: input.cacheControl,
        ServerSideEncryption: sse,
      }),
    ),
  );
  const uploadId = created.UploadId;
  if (!uploadId) throw new StorageUnavailableError();
  try {
    const parts: { ETag?: string; PartNumber: number }[] = [];
    for (let i = 0, n = 1; i < input.body.byteLength; i += PART_SIZE, n += 1) {
      const chunk = input.body.subarray(i, Math.min(i + PART_SIZE, input.body.byteLength));
      const res = await guard(() =>
        client.send(
          new mod.UploadPartCommand({
            Bucket: config.bucket,
            Key: input.key,
            UploadId: uploadId,
            PartNumber: n,
            Body: chunk,
          }),
        ),
      );
      parts.push({ ETag: res.ETag, PartNumber: n });
    }
    await guard(() =>
      client.send(
        new mod.CompleteMultipartUploadCommand({
          Bucket: config.bucket,
          Key: input.key,
          UploadId: uploadId,
          MultipartUpload: { Parts: parts },
        }),
      ),
    );
  } catch (error) {
    await client
      .send(new mod.AbortMultipartUploadCommand({ Bucket: config.bucket, Key: input.key, UploadId: uploadId }))
      .catch(() => undefined);
    throw error;
  }
}

export async function getObjectBytes(key: string, range?: string): Promise<Buffer> {
  const { client, config } = await getS3();
  const { GetObjectCommand } = await import("@aws-sdk/client-s3");
  const res = await guard(() => client.send(new GetObjectCommand({ Bucket: config.bucket, Key: key, Range: range })));
  const bytes = await res.Body?.transformToByteArray();
  if (!bytes) throw new Error("s3_empty_body");
  return Buffer.from(bytes);
}

export async function headObject(
  key: string,
): Promise<{ size: number; contentType?: string; etag?: string; lastModified?: Date } | null> {
  const { client, config } = await getS3();
  const { HeadObjectCommand } = await import("@aws-sdk/client-s3");
  try {
    const res = await guard(() => client.send(new HeadObjectCommand({ Bucket: config.bucket, Key: key })));
    return {
      size: Number(res.ContentLength ?? 0),
      contentType: res.ContentType,
      etag: res.ETag,
      lastModified: res.LastModified,
    };
  } catch (error) {
    if ((error as { code?: string }).code === "not_found") return null;
    throw error;
  }
}

export async function deleteObjects(keys: string[]) {
  const list = keys.filter(Boolean);
  if (!list.length) return;
  const { client, config } = await getS3();
  const mod = await import("@aws-sdk/client-s3");
  if (list.length === 1) {
    await guard(() => client.send(new mod.DeleteObjectCommand({ Bucket: config.bucket, Key: list[0] })));
    return;
  }
  for (let i = 0; i < list.length; i += 1000) {
    const batch = list.slice(i, i + 1000);
    await guard(() =>
      client.send(
        new mod.DeleteObjectsCommand({
          Bucket: config.bucket,
          Delete: { Objects: batch.map((Key) => ({ Key })), Quiet: true },
        }),
      ),
    );
  }
}

export async function copyObject(fromKey: string, toKey: string) {
  const { client, config } = await getS3();
  const { CopyObjectCommand } = await import("@aws-sdk/client-s3");
  await guard(() =>
    client.send(
      new CopyObjectCommand({
        Bucket: config.bucket,
        Key: toKey,
        CopySource: `${config.bucket}/${fromKey.split("/").map(encodeURIComponent).join("/")}`,
      }),
    ),
  );
}

export async function listObjects(prefix: string, limit = 1000) {
  const { client, config } = await getS3();
  const { ListObjectsV2Command } = await import("@aws-sdk/client-s3");
  const out: { key: string; size: number; lastModified?: Date }[] = [];
  let token: string | undefined;
  do {
    const res = await guard(() =>
      client.send(
        new ListObjectsV2Command({
          Bucket: config.bucket,
          Prefix: prefix,
          ContinuationToken: token,
          MaxKeys: Math.min(1000, limit - out.length),
        }),
      ),
    );
    for (const o of res.Contents || []) {
      if (o.Key) out.push({ key: o.Key, size: Number(o.Size ?? 0), lastModified: o.LastModified });
    }
    token = res.IsTruncated ? res.NextContinuationToken : undefined;
  } while (token && out.length < limit);
  return out;
}

export async function presignGet(input: {
  key: string;
  expiresIn: number;
  disposition?: string;
  contentType?: string;
}) {
  const { client, config } = await getS3();
  const { GetObjectCommand } = await import("@aws-sdk/client-s3");
  const { getSignedUrl } = await import("@aws-sdk/s3-request-presigner");
  return getSignedUrl(
    client,
    new GetObjectCommand({
      Bucket: config.bucket,
      Key: input.key,
      ResponseContentDisposition: input.disposition,
      ResponseContentType: input.contentType,
    }),
    { expiresIn: input.expiresIn },
  );
}

/** Presigned single PUT. Content-Type is signed, so the browser must send exactly this type. */
export async function presignPut(input: { key: string; contentType: string; expiresIn: number }) {
  const { client, config } = await getS3();
  const { PutObjectCommand } = await import("@aws-sdk/client-s3");
  const { getSignedUrl } = await import("@aws-sdk/s3-request-presigner");
  return getSignedUrl(
    client,
    new PutObjectCommand({ Bucket: config.bucket, Key: input.key, ContentType: input.contentType }),
    { expiresIn: input.expiresIn, signableHeaders: new Set(["content-type"]) },
  );
}
