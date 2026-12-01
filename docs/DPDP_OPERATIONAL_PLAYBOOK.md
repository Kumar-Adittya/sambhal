# DPDP operational playbook

Operational procedures for India’s DPDP-oriented data subject requests. Complements [`DPDP_PRIVACY_READINESS.md`](./DPDP_PRIVACY_READINESS.md). **Not legal advice.** Org policies and counsel review remain mandatory.

## Verified in product (code)

| Control | Status | Notes |
|---|---|---|
| Consent collection + timestamps | Yes | `consent_records` via `recordConsent` |
| Purpose / channel / policy version | Yes | Stored per consent row |
| WhatsApp opt-out | Yes | `recordOptOut` + `wa_opt_outs` |
| Communication preferences | Yes | `communication_preferences` |
| Privacy audit log | Yes | `privacy_audit_logs` |
| Retention policy defaults | Yes | `data_retention_policies` (auto-delete off by default) |
| Access / portability helper | Yes (9B) | `exportSubjectData` in `src/lib/privacy/dsar.ts` |
| Erasure helper (redaction) | Yes (9B) | `eraseSubjectData` — soft redact, confirm flag required |
| Automated purge job in production | No | Must be scheduled intentionally |
| Full self-serve DSAR portal UI | No | Operator / support process |

## Responding to access requests

1. Authenticate the requester (dealer admin identity + proof of subject mobile/email).  
2. Confirm tenant (`account_id`) — never export cross-tenant.  
3. Run `exportSubjectData(accountId, mobile)` (ops script / future admin UI).  
4. Deliver package over a secure channel; log ticket ID in support system.  
5. Audit row `dsar_export` is written automatically.

## Correction requests

1. Locate lead(s) via mobile within the tenant CRM.  
2. Update fields through normal CRM APIs/UI.  
3. Append a privacy audit note (manual SQL or future admin action) describing the correction.

## Erasure requests

1. Legal / ops approval recorded outside the app.  
2. Call `eraseSubjectData({ accountId, mobile, actorUserId, confirm: true })`.  
3. Effect: lead PII redacted; marketing prefs cleared; consent history retained for dispute.  
4. Portal / WhatsApp provider copies may still need manual deletion in third-party consoles.  
5. Confirm outbound automations honor opt-outs going forward.

## Retention

- Defaults: leads 730d, conversations 365d, consent ~7y (`ensureRetentionPolicy`).  
- Enabling `auto_delete_enabled` requires a scheduled worker **and** legal sign-off — not enabled by Phase 9B code alone.

## Sensitive information handling

- Prefer masking in logs (`maskPii`).  
- Session cookies: `httpOnly`, `sameSite=lax`, `secure` in production.  
- Do not put enquiry message bodies into unstructured external analytics without review.

## Organizational / manual requirements (cannot be code-only)

- Appoint a responsible person / DPO equivalent as required by policy.  
- Maintain a request intake channel and SLA.  
- Vendor DPAs for WhatsApp, Meta, hosting, email.  
- Staff training on consent language on microsites.  
- Counsel review of purposes and notice text.  
- Breach notification process.

## Out of scope (do not introduce V2 features here)

Buyer intelligence, profiling, cross-dealer data lakes, automated legal determinations.
