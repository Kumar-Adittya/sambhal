/**
 * Show or set the bucket CORS rule needed for direct browser uploads
 * (OBJECT_STORAGE_DIRECT_UPLOAD=1). Railway buckets are private and have no CORS by default.
 *
 *   npm run media:cors                                   # print current rule
 *   npm run media:cors -- --set https://sambhaalhub.com https://www.sambhaalhub.com
 *
 * Only PUT (presigned uploads) and GET/HEAD are allowed, only from the given origins.
 */
async function main() {
  const { getS3 } = await import("@/lib/storage/config");
  const { GetBucketCorsCommand, PutBucketCorsCommand } = await import("@aws-sdk/client-s3");
  const { client, config } = await getS3();
  const i = process.argv.indexOf("--set");
  if (i >= 0) {
    const origins = process.argv.slice(i + 1).filter((o) => /^https?:\/\/[^/]+$/.test(o));
    if (!origins.length) throw new Error("Pass one or more origins, e.g. --set https://sambhaalhub.com");
    await client.send(
      new PutBucketCorsCommand({
        Bucket: config.bucket,
        CORSConfiguration: {
          CORSRules: [
            {
              AllowedOrigins: origins,
              AllowedMethods: ["PUT", "GET", "HEAD"],
              AllowedHeaders: ["content-type"],
              ExposeHeaders: ["ETag"],
              MaxAgeSeconds: 3600,
            },
          ],
        },
      }),
    );
    console.log(`CORS set for ${origins.join(", ")}`);
  }
  const res = await client.send(new GetBucketCorsCommand({ Bucket: config.bucket })).catch((e) => ({ error: e?.name }));
  console.log(JSON.stringify(res, null, 2));
}
main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
