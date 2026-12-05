# Pricing verification sheet

Promote to `active` only after verification. Seed migration rows remain `draft` until promoted.

Copy rows into your finance tracker; keep vendor invoices outside git if they contain commercial terms you do not want in the repo.

## Template

| Channel | Provider | Category | Destination | Vendor cost (paise) | Sambhal markup (paise) | Tax (bps) | Unit | Effective from (UTC) | Verification source | Verified by | Verified at | DB status | Price row id |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| sms | msg91 | promotional | IN | | | 1800 | segment | | vendor quote / invoice | | | draft → verified → active | |
| email | amazon_ses | transactional | IN | | | 1800 | message | | | | | | |
| whatsapp | meta_whatsapp | template | IN | | | 1800 | message | | | | | | |

## Admin API flow

1. Create draft/verified version:

```http
POST /api/admin/communications/pricing
{ "channel":"sms", "category":"promotional", "destination":"IN",
  "provider_paise": <vendor+markup base as used by API>,
  "markup_paise": <markup>, "tax_bps": 1800, "unit_label":"segment",
  "status":"verified", "vendor_cost_paise": <vendor>, "verification_source":"invoice_2026-…" }
```

2. Activate after dual review:

```http
POST /api/admin/communications/pricing
{ "action":"activate", "id":"<price-uuid>", "verification_source":"staging_dual_review" }
```

3. Confirm live mode resolves the active row (`COMMUNICATIONS_PROVIDER_MODE=live`).

## Rules

- Never auto-promote draft seed prices.  
- Keep historical versions (insert new rows; expire old with `effective_to` / `status=expired`).  
- Staging and production may share verified numbers but must use separate activation sign-off.  
