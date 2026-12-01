# Multi-brand architecture

## Hierarchy

```
Tenant (accounts)
  └── Brands (brands)
        └── Projects (projects)
              └── Properties (listings)   ← brand_id + project_id
```

Leads may also carry `brand_id` / `project_id` for attribution. Conversation rows may optionally reference `brand_id`.

One tenant can operate multiple brands (gated by plan feature `multi_brand` / `max_brands`). Migration `014` seeds a **default brand** per non-admin account and backfills existing listings/leads onto that brand.

## Tables

### `brands`

| Column | Notes |
|---|---|
| `account_id` | Tenant scope |
| `name`, `slug` | Unique `(account_id, slug)` |
| `logo_url`, `primary_color`, `accent_color`, `theme` | Brand presentation |
| Contact fields | `contact_phone`, `contact_email`, `contact_whatsapp` |
| SEO | `seo_title`, `seo_description` |
| `is_default`, `active` | Exactly one default brand expected per tenant for legacy paths |

API: `GET/POST/PATCH /api/brands` via `src/lib/brands.ts`. Creating additional brands requires `multi_brand` entitlement (first/default brand allowed without the gate).

### `projects`

| Column | Notes |
|---|---|
| `brand_id` | Required parent brand |
| `project_type` | `residential` / `commercial` / `mixed` / `plot` / `other` |
| `status` | `upcoming` / `active` / `completed` / `archived` |
| Location + price band | city, locality, state, pincode, address, lat/lng, price_min/max |
| `amenities`, `gallery`, description, SEO | Content for microsite / bot context |
| `microsite_path`, `published` | Optional path hint; publish flag |

Unique `(brand_id, slug)`.

### Properties (`listings`)

Additive columns from migration `014`:

- `brand_id` → `brands(id)` (nullable for legacy; backfilled to default brand)
- `project_id` → `projects(id)` (nullable)
- `state`, `pincode`

Indexes: `(account_id, brand_id)`, `(account_id, project_id)`.

### Leads

Same additive `brand_id` / `project_id`, plus `source_channel`, `source_detail`, `whatsapp_consent`.

## Brand microsite settings

Table `brand_microsite_settings` (PK `brand_id`) stores per-brand template, colors, banners, contact, SEO, sections, testimonials, and `custom_domain` / `website_path`.

**URL preservation:** Account-level `microsite_settings` and public routes `/site/[slug]/*` remain the canonical customer URLs. Brand settings sit **alongside** account microsite settings — they do not replace or rename existing slug-based microsite paths. Bot and campaign property links continue to use `/site/{accountSlug}/property/{listingId}`.

Custom domains are stored as fields only; DNS/TLS provisioning is **not** claimed production-ready.

## Inventory CSV and brands

Import jobs (`inventory_import_jobs`) may optionally scope to `brand_id` / `project_id`. Confirmed imports attach listings to the account’s default brand when none is specified (`src/lib/inventory/csv.ts`).

## Feature governance

| Key | Meaning |
|---|---|
| `multi_brand` | Allow more than one brand |
| `max_brands` | Numeric limit (plan + `account_feature_overrides`) |

Effective features: `getEffectiveFeatures()` in `src/lib/billing/feature-governance.ts`.

## UI ownership

Portal visual redesign for brand/project screens is owned by **Naman Rampal / Claude**. This document describes data model and API behavior only.
