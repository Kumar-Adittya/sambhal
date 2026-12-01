# Tenant feature entitlements (Phase 9)

## Model

Effective access = **plan defaults** ⊕ **non-expired tenant overrides**.

Override modes:

| Mode | Meaning |
|---|---|
| Inherit plan default | No active override (or expired temporary grant) |
| Enabled | Force feature on |
| Disabled | Force feature off |
| Limit | Numeric override for `max_*` keys |

Temporary grants set `expires_at`. After expiry, the override is ignored and the plan default applies again (row retained for audit; UI can Reset to delete).

## Central service

`src/lib/billing/tenant-entitlements.ts`:

- `getTenantEntitlements(accountId)` — plan, lifecycle, rows with plan_default / effective / source
- `canUseFeature(accountId, featureKey)`
- `getFeatureLimit(accountId, featureKey)`
- `checkFeatureLimit(accountId, featureKey, currentUsage)`
- `setTenantFeatureOverride(...)` — enable/disable/limit/reset + reason + actor

`entitlements.ts` and `feature-governance.ts` delegate to this service so listing limits, brands, ads, bot, and CSV share one path.

## Sources

Each feature row reports `source`:

- `plan` — from `plan_features`
- `demo_fallback` — demo account without paid row (Growth)
- `override` — permanent tenant override
- `temporary_override` — override with future `expires_at`

## Admin UI

`/admin/entitlements` — pick a dealer, view the matrix, Enable / Disable / Set limit / Reset. Optional reason + temporary expiry.

API: `GET/POST /api/admin/features` (Super Admin only).

## Enforcement

Server routes must call `requireFeature` / `checkFeatureLimit` / `assertCanCreateListing`. Over-limit responses return HTTP 402 with a clear upgrade message. Existing dealer data is never deleted when limits drop or features disable.

## Audit

Every override writes:

- `feature_access_history` (previous_value, new_value, reason, actor)
- `subscription_audit_logs` (`feature_override.*` actions)
