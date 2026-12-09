# Object storage (media) — architecture and runbook

All uploaded files go through one service, `src/lib/storage/media-service.ts`, into one
S3-compatible bucket (Railway bucket in production). Every file has a row in `media_assets`.

## 1. Audit (before this change)

| Area | Before | Now |
|---|---|---|
| Storage abstraction | `src/lib/storage/object-store.ts` (local disk or S3 via `S3_*` env), keys `<accountId>/<purpose>/yyyy/mm/…` | Same module kept for inbox; S3 calls moved to `s3-ops.ts`, config to `config.ts` (`OBJECT_STORAGE_*`, old names still work); local driver now blocks path traversal |
| Property photos/video | `POST /api/listings/media` → local disk on Railway (lost on redeploy), URL `/media/listings/<account>/listing-media/…` | `/api/media/uploads` (+ old endpoint kept), tenant/property prefixes, `media_assets` rows, thumbnails |
| Floor plans, documents | not supported | Property form “Photos & video” step; floor plans public, documents private |
| Microsite logo/banners | base64 `data:` URLs written into `microsite_settings` | Uploaded to `microsites/main/…`; favicon added (`microsite_settings.favicon_url`) |
| Inbox attachments | `inbox_attachments` + object-store (`<accountId>/inbox/…`) | Unchanged, but now lands in the same bucket when `OBJECT_STORAGE_*` is set |
| Brand logos, onboarding logo, agent/user photos, campaign attachments, WhatsApp brochures | URL text fields only; no uploads exist | Service + API support these modules/roles; **UI not wired yet** (see §8) |

## 2. Object keys

```
sambhaal/tenants/<tenant-slug>/
  properties/<listing-id>/{cover,gallery,floor-plans,documents,videos}/
  microsites/<main|brand-id>/{branding/logo,branding/favicon,banners,banners/mobile,gallery,projects,amenities,testimonials}/
  agents/<user-id>/{profile,documents}/     users/<user-id>/profile/
  company/{logos,branding,documents}/        campaigns/<campaign-id>/{images,attachments}/
  whatsapp/<conversation-id>/{brochures,attachments}/   general/{images,documents}/
```
File name: `<yyyymm>-<20 hex random>-<sanitised original name>`; images also get `<key>.thumb.webp` (480 px).
Files uploaded before a property is saved sit in `properties/_unassigned/…` and are moved under the
property id on save (asset id and URL stay the same). Role → folder/visibility map: `src/lib/media-rules.ts`.

## 3. Security

- Tenant = server session account (`getApiDealerContext`), never a slug/id from the browser. Entity ids
  (listing, brand, user, campaign) are checked to belong to that tenant before an upload starts.
- Every key is checked to start with the tenant prefix; `..`, `\`, NUL and empty segments are rejected.
- Type is checked from the file's first bytes (JPG/PNG/WebP/PDF/ICO/MP4/WebM/MOV); SVG/HTML never accepted.
  Direct uploads are re-checked on `/complete` and deleted if they lie about their type or size.
- Bucket stays private. Public files (photos, floor plans, videos, microsite branding) are served at
  `/media/a/<asset-id>/<name>`: images streamed with immutable caching (works with `next/image`), videos
  and PDFs 302 to a 1-hour presigned URL (bucket serves byte ranges; no app egress).
- Private files (property documents, campaign attachments, brochures) 404 on the public route; only
  `/api/media/<id>/download` (logged-in, same tenant) issues a 5-minute signed URL.
- Credentials are read only on the server; they never appear in URLs, responses or logs.

## 4. API

| Route | Purpose |
|---|---|
| `POST /api/media/uploads` | `{module, role, entity_id?, file_name, mime_type, size}` → pending asset + PUT target (presigned bucket URL, or `/api/media/uploads/:id`) |
| `PUT /api/media/uploads/:id` | server-mode bytes (≤ 9 MB because of the Next.js 10 MB proxy body limit) |
| `POST /api/media/uploads/:id/complete` | direct-mode finish: verify size + real type, thumbnail |
| `GET /api/media?module=&entity_id=&role=` | list tenant files |
| `GET/DELETE /api/media/:id` | metadata / delete |
| `GET /api/media/:id/download` | private file → signed URL redirect |
| `GET /api/media/usage` | bytes, files, est. USD/month per module (`?all=1` for super admin) |
| `GET /media/a/:id/:name` | public delivery (`?v=thumb` for the preview) |

Listings API accepts `floor_plans` and `documents` (arrays of asset URLs) next to `images`/`video_url`,
links them, deletes files that were removed, drops URLs of other tenants' files, and deletes all of a
property's files when the property is deleted. `PATCH /api/microsite` does the same for logo, favicon, banners.

## 5. Railway configuration

Service variables (copy from the bucket's Credentials tab; Railway also offers them as references):

```
OBJECT_STORAGE_ENDPOINT=https://t3.storageapi.dev
OBJECT_STORAGE_REGION=auto
OBJECT_STORAGE_BUCKET=<bucket name>
OBJECT_STORAGE_ACCESS_KEY_ID=<from Railway>
OBJECT_STORAGE_SECRET_ACCESS_KEY=<from Railway>
OBJECT_STORAGE_SIGNING_SECRET=<long random string>
```
Optional: `OBJECT_STORAGE_FORCE_PATH_STYLE=1` only if the Credentials tab says path-style.
Direct browser uploads (bigger files: images 15 MB, videos 200 MB, documents 50 MB, and no app egress):
`npm run media:cors -- --set https://sambhaalhub.com https://www.sambhaalhub.com`, then `OBJECT_STORAGE_DIRECT_UPLOAD=1`.
Migration `038_media_assets.sql` runs with the normal deploy migrate step.
Daily cleanup of abandoned uploads (Railway cron): `npm run media:purge`.

## 6. Moving existing files

```
npm run media:migrate                      # dry run, writes reports/media-migration-<time>.json
npm run media:migrate -- --apply --verify  # upload, record, rewrite DB references, checksum-verify
npm run media:migrate -- --rollback reports/media-migration-<time>.json
```
Covers `/media/listings/…` local files (`listings.images` order kept, `video_url`) and base64 images in
`microsite_settings.logo_url/banner_images`, `brands.logo_url`, `dealer_profiles.logo_url/profile_photo_url`.
Never deletes originals; skips values already on `/media/a/…`; replaces a DB value only if it hasn't
changed since it was read. Old `/media/listings/…` files written to Railway's ephemeral disk before a redeploy
are already gone; the report lists them as `failed` and leaves the reference untouched.

## 7. Cost

Railway buckets: $0.015 per GB-month storage; S3 API calls and bucket egress free; service egress billed.
Presigned delivery (videos, PDFs, direct uploads) avoids service egress; streamed images use it once per
size thanks to immutable caching / the Next.js image cache. `GET /api/media/usage` reports per-tenant use.

## 8. Not done yet

- Upload UI for brand logos, agent/user profile photos, campaign attachments, WhatsApp brochures,
  microsite gallery/amenity/testimonial/about/custom-section images and mobile banners (templates have
  no slots for most of these yet). The service and API already accept those modules/roles.
- Inbox attachments still use their own table and the older key layout (same bucket).
- Browser-side multipart upload (single presigned PUT is used, fine up to the 200 MB video limit).
- Microsite templates don't play `video_url` yet; brand microsites (`brand_microsite_settings`) have no editor.

Tests: `npm run test:media` (in-memory S3 via aws-sdk-client-mock).
