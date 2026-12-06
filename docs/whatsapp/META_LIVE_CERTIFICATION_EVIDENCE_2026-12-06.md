# WhatsApp Live Certification Evidence Ledger — 2026-12-06

**Phase 4 commit:** _(filled after commit)_  
**Prior Phase 3:** `009b07d` / `1090eda`  
**Date:** 2026-12-06  
**Final staging decision: BLOCKED**

This dated report documents the evidence ledger implementation and the current absence of real Meta traffic. It does **not** claim staging PASS or Live Certified.

---

## Delivered

| Item | Status |
|------|--------|
| Table `wa_certification_evidence` (migration `026`) | Shipped |
| Idempotent schema via `ensureWaCertificationEvidenceSchema` | Shipped |
| Evidence service (`certification-evidence.ts`) | Shipped |
| Probe / template send / webhook verify / inbound / delivery wiring | Shipped |
| Sanitize credentials, phones, message ids, detail JSON | Shipped |
| Demo / mock / fixture cannot `qualifies_as_live` | Shipped + tested |
| Production env rows never qualify as staging live | Shipped + tested |
| Admin history on `/admin/whatsapp` + `GET /api/admin/whatsapp/evidence` | Shipped |
| Dealer APIs cannot edit ledger (insert-only, no dealer routes) | Shipped |

---

## Certification rules (enforced)

| Gate | Rule | This session |
|------|------|--------------|
| Configuration Ready | Valid platform + tenant configuration | **FAIL** (secrets still absent) |
| Connection Verified | Meta API evidence + webhook verify in **staging** ledger | **FAIL** |
| Live Certified | Staging ledger inbound + outbound template | **FAIL** |
| Template certification | Live `outbound_template` ledger row | **FAIL** |
| Multi-tenant certification | ≥2 tenants Live Certified in staging | **FAIL** |
| Fixtures | Never `qualifies_as_live` | **PASS** (automated) |

---

## Evidence ledger (staging environment)

| Event type | Live-qualified rows | Notes |
|------------|---------------------|-------|
| `meta_probe` | **0** | No authorized staging Graph credentials |
| `webhook_verify` | **0** | No Meta challenge against staging host recorded |
| `outbound_template` | **0** | No live template send |
| `inbound_message` | **0** | No Meta inbound webhook |
| `delivery_status` | **0** | No delivery/read callbacks |
| `template_sync` | **0** | Not run against Graph |

Sanitized message IDs: **none**  
Webhook event timestamps: **none**

Environment isolation: staging certification queries only `environment = 'staging'`. Production evidence cannot mix into staging PASS.

---

## Automated tests

```
npm run test:whatsapp
```

Includes certification-evidence suite: demo/fixture/mock rejection, production isolation, staging live claim + sanitization, demo send does not increment live outbound count.

These tests **must not** be interpreted as Meta staging certification.

---

## Operator next steps

1. Set staging-only secrets and `WHATSAPP_CERTIFICATION_ENVIRONMENT=staging` on the staging host (never production tokens).
2. Run admin probe → expect `meta_probe` / `template_sync` ledger rows with `qualifies_as_live=true`.
3. Complete Meta webhook GET challenge → `webhook_verify` row.
4. Send approved template to Meta **test** numbers → `outbound_template` with sanitized `wamid…`.
5. Receive reply + status callbacks → `inbound_message` / `delivery_status`.
6. Confirm `/admin/whatsapp` evidence history and re-issue a dated addendum with redacted ids.

---

## Decision

**STAGING CERTIFICATION: BLOCKED** — ledger ready; real Meta traffic evidence still absent. Do not mark Live Certified or deploy live WhatsApp to production from this report.
