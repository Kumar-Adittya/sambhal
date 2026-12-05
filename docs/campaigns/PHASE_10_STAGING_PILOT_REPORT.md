# Phase 10 – Staging infrastructure & live provider verification report

Date: 2026-12-05  
Baseline: wallet security audit **PASS** ([`WALLET_SECURITY_AUDIT.md`](./WALLET_SECURITY_AUDIT.md))  
Constraints honored: no production deploy; no general dealer campaigns; no real-customer messaging; channels fail-closed when empty on live hosts; Razorpay wallet top-up deferred; no fabricated live proofs.

---

## Verdict

| Area | Status |
|---|---|
| Code safety for controlled staging pilot | **PASS** |
| Provider readiness documentation | **PASS** |
| Local communications / billing regression | **PASS** |
| Staging infrastructure availability | **BLOCKED** |
| SES / MSG91 / Meta live proofs | **BLOCKED** |
| Internal pilot execution | **BLOCKED** |
| Production dealer enablement | **BLOCKED** (explicit non-goal) |

---

## Step 1 – Staging prerequisites (audit)

| Requirement | Exact need | Agent status |
|---|---|---|
| Staging app URL + HTTPS | Preview/VM HTTPS host for webhooks | **MISSING** |
| Staging PostgreSQL | Dedicated DB; not production | **MISSING** |
| Migrations + rollback | `npm run migrate` includes `022_…`; backup first; [`MIGRATION_022_ROLLBACK.md`](./MIGRATION_022_ROLLBACK.md) | Docs **PASS**; apply **BLOCKED** |
| Secret storage | Host secret manager / gitignored `.env.staging` from `.env.staging.example` | **MISSING** |
| Dispatch secret | `COMM_DISPATCH_SECRET` → `POST /api/webhooks/communications-dispatch` | **MISSING** |
| Admin + pilot dealer | Super admin for credits; one internal dealer account | **MISSING** (seed demos exist locally only) |
| Recipient allowlist | `COMM_STAGING_ALLOWLIST_EMAILS` / `_PHONES` | **MISSING** |

Owner actions: [`STAGING_INFRASTRUCTURE_OWNER_HANDOFF.md`](./STAGING_INFRASTRUCTURE_OWNER_HANDOFF.md).

---

## Step 2 – Provider readiness (independent)

See [`PROVIDER_READINESS_MATRIX.md`](./PROVIDER_READINESS_MATRIX.md).

| Provider | Development | Staging host | Live Provider Verified |
|---|---|---|---|
| SES Email | **PASS** | **BLOCKED** | **BLOCKED** |
| MSG91 SMS | **PASS** | **BLOCKED** | **BLOCKED** |
| Meta WhatsApp | **PASS** | **BLOCKED** | **BLOCKED** |

Channels may be proven independently; do not wait for all three.

---

## Step 3 – Environment safety (verified in code/tests)

| Control | Result |
|---|---|
| Empty `COMMUNICATIONS_ENABLED_CHANNELS` on live/production-like host disables all dispatch | **PASS** (fail-closed; tests + preflight) |
| Explicit `none`/`off`/`disabled` disables all | **PASS** |
| Staging allowlist enforced when configured | **PASS** |
| `COMM_STAGING_MAX_BATCH` enforced (cap 50, staging default 1) | **PASS** |
| Provider secrets server-side only (not `NEXT_PUBLIC_` for MSG91/SES/Meta secrets) | **PASS** |
| Missing credentials block only that channel’s live path / env checks for enabled channels | **PASS** |
| Razorpay wallet top-up not required | **PASS** (deferred) |
| Subscription billing unaffected | **PASS** (`test:billing` 23/23) |

---

## Step 4 – Live proof preparation (no sends executed)

Procedures: [`LIVE_PROVIDER_PROOF_PROCEDURES.md`](./LIVE_PROVIDER_PROOF_PROCEDURES.md) (updated with operator approval gates).

| Proof | Recipients | Operator approval | Executed this session |
|---|---|---|---|
| One email | Allowlisted inbox only | Required before send | **No** — **BLOCKED** |
| One SMS | Allowlisted MSISDN only | Required before send | **No** — **BLOCKED** |
| One WhatsApp | Allowlisted WA id only | Required before send | **No** — **BLOCKED** |

Evidence to record per proof: provider accept id prefix, delivery webhook status, wallet before/after, ledger rows, billing_state.

---

## Exact environment variables (names only — no secret values)

### Always (staging)

```text
NODE_ENV=production
# VERCEL_ENV=preview
DATABASE_URL=
COMMUNICATIONS_PROVIDER_MODE=live
COMMUNICATIONS_ENABLED_CHANNELS=          # empty or none until a channel is Live Provider Verified
COMM_DISPATCH_SECRET=
COMM_STAGING_MAX_BATCH=1
COMM_STAGING_ALLOWLIST_EMAILS=
COMM_STAGING_ALLOWLIST_PHONES=
PORTAL_CREDENTIALS_KEY=
PORTAL_WEBHOOK_SECRET=
COMMUNICATIONS_WALLET_TOPUP_ENABLED=0
```

### Per channel (only when that channel will be enabled)

```text
# Email
SES_FROM_EMAIL=
SES_WEBHOOK_SECRET=
AWS_REGION=
AWS_ACCESS_KEY_ID=
AWS_SECRET_ACCESS_KEY=
SES_ALLOW_SNS_WITHOUT_SHARED_SECRET=0

# SMS
MSG91_AUTH_KEY=
MSG91_SENDER_ID=
MSG91_TEMPLATE_ID=
MSG91_WEBHOOK_SECRET=

# WhatsApp
WHATSAPP_APP_SECRET=
WHATSAPP_REQUIRE_SIGNATURE=1
WHATSAPP_WEBHOOK_VERIFY_TOKEN=
META_APP_ID=
META_APP_SECRET=
WHATSAPP_EMBEDDED_SIGNUP_CONFIG_ID=
```

### Optional (SaaS subscription only — not wallet top-up)

```text
RAZORPAY_KEY_ID=
RAZORPAY_KEY_SECRET=
RAZORPAY_WEBHOOK_SECRET=
RAZORPAY_MODE=test
```

---

## Migration & rollback

1. Snapshot / `pg_dump` staging DB.  
2. `npm run migrate` (applies `022_communications_production_hardening.sql` if pending).  
3. Verify columns/tables per [`MIGRATION_022_ROLLBACK.md`](./MIGRATION_022_ROLLBACK.md).  
4. Soft rollback: set `COMMUNICATIONS_ENABLED_CHANNELS=none` (or empty on live).  
5. Hard rollback: restore backup; prefer soft rollback keeping additive schema.

---

## Internal pilot approval checklist

- [ ] Staging HTTPS + secrets + migration 022 verified  
- [ ] Allowlists documented (purpose only; no full secrets in git)  
- [ ] Active pricing for the single channel under test  
- [ ] Pilot dealer wallet credited by Super Admin (ledger reason + reference)  
- [ ] `COMMUNICATIONS_ENABLED_CHANNELS` still `none` until Live Provider Verified  
- [ ] Operator named and **written approval** for the single-recipient proof  
- [ ] Proof executed; evidence recorded (id prefixes, wallet delta, webhook)  
- [ ] Channel enable for pilot only; `COMM_STAGING_MAX_BATCH=1`  
- [ ] Monitor delivery, wallet, webhooks, reporting  
- [ ] Pause campaigns / set channels back to `none` after pilot  
- [ ] **No** production deploy; **no** general dealer campaign enable  

---

## Regression (this phase)

| Command | Result |
|---|---|
| `npm run test:communications` | **30/30 PASS** |
| `npm run test:billing` | **23/23 PASS** |
| `npx tsc --noEmit` | **PASS** |
| `npm run verify:communications-staging` | **PASS** helpers (`empty_live_channels_all_off: true`) |
| Production build | Compile + static generation; `.next/BUILD_ID` present |

---

## Missing infrastructure & credentials (owner actions)

1. Provision staging HTTPS host and secret store.  
2. Provision staging Postgres; backup; apply migrations.  
3. Fill env from `.env.staging.example` (channels empty/`none`).  
4. Configure SES **or** MSG91 **or** Meta (independently) with allowlisted internal recipient.  
5. Activate pricing for that channel only.  
6. Obtain written operator approval; run one-recipient proof.  
7. Only then set `COMMUNICATIONS_ENABLED_CHANNELS` to that channel for internal pilot.

**Do not fabricate Live Provider Verified.**
