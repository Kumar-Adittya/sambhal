# Call Campaign Go-Live Checklist

## Code readiness

- [x] Voice schema migration `028`
- [x] Mock provider + Exotel live adapter (credential-gated)
- [x] Compliance gates before dial
- [x] Agent queue + automated dispatch lease
- [x] Webhooks with tenant resolution from call id
- [x] Portal + admin surfaces
- [x] Entitlements + docs

## Operator blockers (must clear before production PSTN)

- [ ] Provider account approved (Exotel or chosen vendor)
- [ ] TRAI-compliant calling numbers assigned
- [ ] Webhook public URL + signature secret configured
- [ ] `VOICE_PROVIDER_MODE=live` and `VOICE_LIVE_AUTHORIZED=true` set intentionally
- [ ] DND/registry strategy approved by legal/compliance
- [ ] Recording disclosure + retention policy configured
- [ ] Staging evidence of authorized test calls attached to `CALL_CAMPAIGN_TEST_RESULTS.md`
- [ ] Explicit production deploy approval

## Pricing model

Separate ledger concepts:

1. Provider cost (`provider_paise`)
2. Platform markup (`markup_paise`)
3. Tax (`tax_bps`)
4. Tenant wallet debit / subscription entitlement

Do not assume application price equals provider invoice.
