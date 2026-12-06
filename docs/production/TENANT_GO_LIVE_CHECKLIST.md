# Tenant Go-Live Checklist

**Date:** 2026-12-06  
Marks: **M** = Mandatory · **C** = Conditional · **O** = Optional  
Distinguish **Platform** (ops) vs **Tenant** (dealer).

---

## Platform-level (before any real dealer)

| Item | Mark | Owner |
|------|------|-------|
| Staging + production Postgres separated | M | DevOps |
| `ALLOW_DEMO_SEED=0` on production | M | DevOps |
| Bootstrap admin credentials from secrets | M | DevOps |
| HTTPS staging URL for webhooks | M | DevOps |
| `PORTAL_CREDENTIALS_KEY` (≥32) | M | DevOps |
| Communications dispatch cron + `COMM_DISPATCH_SECRET` | M if campaigns live | DevOps |
| Provider secrets only after sandbox proof | M | DevOps + Meta admin |
| Super-admin verified on `/admin` | M | Ops |

---

## Business information (tenant)

| Item | Mark |
|------|------|
| Business / trade name | M |
| Legal entity name (if billing/KYC) | C |
| Business address | M |
| Primary contact phone/email | M |
| Logo (microsite/branding) | O |
| Authorized administrator identity | M |

---

## User setup (tenant)

| Item | Mark |
|------|------|
| Dealer admin login | M |
| Sales users | C |
| Campaign managers | C |
| Support users | O |
| Roles/permissions reviewed | M |
| Password reset / email path tested | C |

---

## Communication setup

### WhatsApp (if plan includes `whatsapp_inbox`)

| Item | Mark | Level |
|------|------|-------|
| Meta Business Manager access | M | Tenant + Meta admin |
| WhatsApp Business Account (test then live) | M | Tenant |
| Phone Number ID | M | Tenant |
| Access token (long-lived) stored encrypted | M | Tenant (via portal) |
| Business verification | C | Meta |
| Approved message templates | M for outbound outside window | Tenant/Meta |
| Platform webhook URL + verify token | M | Platform |
| `WHATSAPP_APP_SECRET` + signature required | M | Platform |
| Consent / opt-out policy documented | M | Tenant |
| Staging evidence on `/admin/whatsapp` | M before prod WA | Ops |

### SMS / Email campaigns

| Item | Mark | Level |
|------|------|-------|
| MSG91 auth + sender + DLT templates | M if SMS enabled | Platform/Tenant |
| SES verified domain | M if email enabled | Platform |
| Wallet credits granted | M | Platform admin |
| Suppression / consent lists understood | M | Tenant |

---

## Campaign / Meta Ads setup

| Item | Mark |
|------|------|
| Meta ad account connected via OAuth | C (if `ad_manager`) |
| Ad account payment method at Meta | M if publishing ads | Tenant (at Meta — never spend without approval) |
| Audience + consent rules | M |
| Approved creatives | M |
| Budget caps agreed | M |
| Platform `META_APP_ID/SECRET` | M | Platform |

---

## Lead provider / portal setup (per portal used)

| Item | Mark |
|------|------|
| Partner account approved | M |
| API/feed credentials stored via integrations UI | M |
| Webhook URL configured at partner (or feed schedule) | M |
| Field mapping validated | M |
| Test lead received into correct tenant | M |
| Duplicate rules reviewed | C |
| Live publish **not** enabled until partner confirms | M |

Portals in product: 99acres, Housing.com, Magicbricks, Justdial, NoBroker — each **partner-gated**.

---

## Property setup

| Item | Mark |
|------|------|
| Property details complete | M |
| Images (authorized) | M |
| Location / pricing / amenities | M |
| Ownership / listing authorization | M |
| Portal-specific required fields | C |
| Microsite published if used | O |

---

## Subscription

| Item | Mark |
|------|------|
| Plan selected (starter/growth/business/enterprise) | M |
| Features match entitlements | M |
| Usage limits communicated | M |
| Billing details / Razorpay or manual payment | M |
| Payment confirmation recorded | M |
| Production tenant `is_demo=false` | M |

---

## Go-live sign-off

Tenant may go live for **CRM + listings + microsite** when subscription + users + inventory are ready.

Tenant may go live for **WhatsApp / campaigns / portals / ads** only when corresponding rows above are complete **and** staging evidence is not BLOCKED for that channel.
