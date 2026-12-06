# Certification evidence template

Copy into `docs/staging/evidence/<provider>/<YYYYMMDD>-<scenario>.md` (no secrets, no full phone numbers — last-4 only).

```markdown
# Evidence

- Verification ID: STG-YYYYMMDD-###
- Date/time (UTC):
- Environment: staging | local_mock
- Provider: meta_whatsapp | msg91 | ses | exotel | razorpay | internal
- Test scenario:
- Test tenant (slug):
- Correlation ID / request id:
- Sanitized result:
- Pass/Fail:
- Status class: CODE_VERIFIED | MOCK_VERIFIED | STAGING_CONFIGURED | STAGING_VERIFIED | PROVIDER_SANDBOX_VERIFIED | LIVE_PROVIDER_VERIFIED
- Supporting references: (log timestamps, Meta webhook delivery id last-6, screenshot path)
```

## JSON companion (optional)

`docs/staging/evidence/schema.json` describes fields for tooling. Do not store secrets in evidence files.
