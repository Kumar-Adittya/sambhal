# Meta creative guide (Phase 9F)

## Supported formats

- Image: JPEG, PNG, WebP (local validation; max 30MB)
- Video: MP4, MOV
- Carousel: schema reserved; full carousel publish path not claimed as complete

## Creative fields

Primary text, headline, description, CTA, destination URL, optional lead form id, Facebook Page id, Instagram actor id.

## Preview

`attachLocalPreview` builds a **local** HTML preview. It is labeled `preview_source=local` and is **not** a Meta Ad Preview API result. Meta preview can be added later when a published creative id exists.

## Media storage

`media_url` / `media_storage_key` store dealer-provided references. Private cloud credentials are never returned by APIs. Do not ship copyrighted sample creatives.

## Status

`draft` → `uploaded` → `published` (after Meta creative id) / `failed` / `archived` / `demo`.
