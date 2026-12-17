# Meta WhatsApp Execution Tracker

**Started:** 2026-12-17 · **Branch:** `claude/project-thread-if7zau` (from `main` @ `613ee05`)
Status: `done` · `in_progress` · `pending` · `blocked_manual` (needs Naman / Meta) · `blocked_approval` (needs Naman's go-ahead)

"done" for code means tests pass locally. Live acceptance needs real Meta evidence and is tracked separately below.

## Phases

| # | Phase | Status | Notes |
|---|---|---|---|
| 1 | Repository audit | **done** | `META_WHATSAPP_AUDIT.md`, plan, this tracker. No code changed. |
| 2 | Meta Developer App config | blocked_manual | Needs Naman in Meta Business Suite / developers.facebook.com. Dev-account email change is on a Meta security hold. |
| 3 | Embedded Signup v4 / OAuth | pending | Waits on decision A/B and app config id |
| 4 | Phone number config + health | pending | |
| 5 | Webhooks | pending | S1 fix first |
| 6 | Template sync | pending | |
| 7 | Contacts & consent | pending | |
| 8 | Campaign execution | pending | |
| 9 | Billing & wallet | pending | Needs verified INR rate card from Naman |
| 10 | Automated tests | pending | Baseline: 1 failing WA test on main |
| 11 | Live WhatsApp test | blocked_approval | One authorized test number only |
| 12 | Production readiness | pending | Railway, not AWS |

## Baseline (2026-12-17)

| Check | Result |
|---|---|
| `tsc --noEmit` | PASS |
| `test:whatsapp` | 96/97 (gateway campaign queue test: `blocked: 1`, wallet) |
| `test:communications` (mock) | 47/47 |
| Live webhook reachability | not checked (container can't reach sambhaalhub.com) |

## Manual Meta Dashboard checklist (Naman)

| # | Action | Status |
|---|---|---|
| M1 | Confirm portfolio admin access; list existing apps (reuse "Sambhaal" if present) | pending |
| M2 | Clear the developer-account email security hold | pending |
| M3 | App: WhatsApp product + Facebook Login for Business | pending |
| M4 | App domains, Privacy, Terms, Data-deletion URLs | pending |
| M5 | Webhook callback + verify token + field subscriptions | pending (after S1 fix is live) |
| M6 | ES v4 configuration → config ID | pending |
| M7 | WABA billing currency INR + payment method (**before 2026-12-31**) | pending |
| M8 | Business Verification status | pending |
| M9 | App Review for Advanced Access (only for option B) | pending |
| M10 | Railway variables pasted by Naman | pending |

## Acceptance criteria (live evidence only)

- [ ] Meta Developer App configured
- [ ] Required permissions available
- [ ] Tenant sambhaalhub connected
- [ ] WABA mapped
- [ ] Phone registered
- [ ] Token stored encrypted (non-default key)
- [ ] Webhook verification passes
- [ ] Webhook signature verification passes
- [ ] Approved templates sync
- [ ] Contacts + consent validation work
- [ ] Campaign created
- [ ] Campaign queued
- [ ] Real message delivered
- [ ] Reply in Inbox
- [ ] Status updates correct
- [ ] Analytics correct
- [ ] Wallet billing correct
- [ ] Multi-tenant isolation tests pass
- [ ] Production readiness independently verified

## Decision log

| Date | Decision |
|---|---|
| 2026-12-17 | Phase 1 audit only; no code changes until Naman reviews findings. |
| 2026-12-17 | Backend/migration work approved by Naman's request as an exception to the UX-only rules. |
| 2026-12-17 | No Vercel actions; production is Railway from `main`. No deploys or live sends without Naman's go-ahead. |
