# Meta Release B testing

## Automated (no real spend)

```bash
npm run test:phase9f
npm run test:phase9e
npm run test:phase8
npm run test:journeys
```

Coverage includes demo campaign creation, targeting/budget validation, publish confirmation, demo publish block, insights normalization, lead attribution/dedupe, tenant isolation, pause/resume, token-missing publish failure.

Meta Graph calls in publish tests are not exercised against production Ad Accounts; failure paths use missing tokens.

## Manual (authorized dealer / Meta test assets only)

1. Configure Meta app + OAuth (Phase 9E).
2. Connect live Ad Account / Page / IG.
3. Create live draft (not demo), ad set, creative, ad.
4. Review → publish with `confirm_publish` + idempotency key.
5. Confirm Meta objects exist as PAUSED; resume carefully with minimal budget.
6. Refresh insights; confirm spend matches Ads Manager for the same window.
7. Submit a Lead Ads test lead; confirm CRM attribution fields.

**Do not** run automated CI against paid Ad Accounts.
