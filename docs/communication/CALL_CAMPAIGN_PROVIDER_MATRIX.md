# Call Campaign Provider Matrix

| Provider | Status in code | Click-to-call | Outbound auto | IVR | Recording | TTS | Notes |
|----------|----------------|---------------|---------------|-----|-----------|-----|-------|
| mock | sandbox_only | yes | yes | yes | yes | yes | Deterministic; no PSTN |
| exotel | sandbox_only adapter | yes (live HTTP) | yes (live HTTP) | yes | yes | no | Requires sid/apiKey/apiToken; live only when mode=live + authorized |
| knowlarity | blocked stub | no | no | no | no | no | Implement after official API eligibility |
| myoperator | blocked stub | no | no | no | no | no | Implement after official API eligibility |
| ozonetel | blocked stub | no | no | no | no | no | Implement after official API eligibility |

## Credentials (Exotel)

- `apiKey`, `apiToken`, `sid`, optional `subdomain`, `callerId`, `webhookSecret`
- Stored encrypted in `voice_provider_credentials.secret_encrypted`
- Never returned to frontend

## Account / regulatory blockers

- Exotel (and peers) require approved business accounts and TRAI-compliant CLI numbers.
- Automated voice / promotional calling may require additional provider + telecom approvals.
- External DND registry sync is **not** wired; local `suppression_list` + consent only until an authorized registry source is configured.

## Webhooks

`POST /api/webhooks/voice/{provider}`

Tenant is resolved from `voice_calls.provider_call_id`, not from an unverified body `account_id`.
