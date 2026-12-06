# Staging activation pack

Local preparation artifacts for the consolidated staging milestone.

| Document | Purpose |
|----------|---------|
| [`STAGING_ACTIVATION_REPORT.md`](./STAGING_ACTIVATION_REPORT.md) | Consolidated A–P report + go/no-go |
| [`INFRASTRUCTURE_READINESS_MATRIX.md`](./INFRASTRUCTURE_READINESS_MATRIX.md) | Hosting / DB / workers matrix |
| [`MIGRATION_030_035_CHECKLIST.md`](./MIGRATION_030_035_CHECKLIST.md) | Migration validation + authorized execute steps |
| [`ENV_SECRET_INVENTORY.md`](./ENV_SECRET_INVENTORY.md) | Env/secret inventory |
| [`PROVIDER_VERIFICATION_PROCEDURES.md`](./PROVIDER_VERIFICATION_PROCEDURES.md) | Meta / MSG91 / SES / Exotel / Razorpay |
| [`E2E_QA_CHECKLIST.md`](./E2E_QA_CHECKLIST.md) | 28 staging E2E scenarios |
| [`SECURITY_AND_OBSERVABILITY.md`](./SECURITY_AND_OBSERVABILITY.md) | Security + health/ops |
| [`CERTIFICATION_EVIDENCE_TEMPLATE.md`](./CERTIFICATION_EVIDENCE_TEMPLATE.md) | Evidence file format |
| [`evidence/`](./evidence/) | Evidence schema + future proofs |

## Local commands

```bash
npm run typecheck
npm run lint
npm run test:whatsapp
npm run test:comms
npm run test:whatsapp-load
npm run validate:migrations
npm run validate:staging-env
npm run build:safe
```

Do not push, deploy, or migrate shared staging without explicit authorization.
