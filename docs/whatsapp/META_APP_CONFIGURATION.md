# Meta App Configuration — Sambhaal's own WhatsApp number (Option A)

**Date:** 2026-12-17 · **Who does this:** Naman (Claude never types passwords, secrets or PINs)
**Goal:** connect Sambhaal's own WhatsApp Business number to the `sambhaalhub` workspace on https://sambhaalhub.com, using Sambhaal's own business portfolio. No App Review and no Tech Provider status are needed for this, because the app only talks to assets the portfolio owns.

Do the steps in order. Stop and tell Claude at any screen that differs from what is described, or at any security / verification checkpoint.

---

## 0. Before you start (5 min)

1. Use the Sambhaal business portfolio **ID 2598610337287049** (confirmed by Naman 2026-12-18): https://business.facebook.com/latest/home?business_id=2598610337287049 . Sign in with the Facebook account that is **Admin** of this portfolio. The Facebook Page / Instagram (Sambhaalhub / sambhaalai) are tied to an older email/account; that doesn't matter for WhatsApp, as long as the app, the WABA and the System User all sit under portfolio 2598610337287049. Wherever a step below says "Sambhaal business portfolio", pick this one (check the ID in Settings → Business info if two portfolios have similar names).
2. Open https://developers.facebook.com. If it shows the email-change **security hold**, finish or wait it out first; app settings cannot be saved while it is active.
3. Have ready: a phone that can receive SMS/voice for the WhatsApp number you will use. The number **must not** be active on the WhatsApp or WhatsApp Business phone app (delete that account first, or use a fresh number).

## 1. Find or create the app

1. developers.facebook.com → **My Apps**. If an app named Sambhaal (or any app linked to the Sambhaal portfolio with the WhatsApp product) exists, **reuse it**. Do not create a duplicate.
2. Otherwise: **Create app** → use case **Other** → type **Business** → name `Sambhaal` → contact email → **Business portfolio:** Sambhaal → Create.
3. App settings → **Basic**:
   - App domains: `sambhaalhub.com`
   - Privacy Policy URL: `https://sambhaalhub.com/privacy`
   - Terms of Service URL: `https://sambhaalhub.com/terms`
   - User data deletion: choose "Data deletion instructions URL" → `https://sambhaalhub.com/privacy` for now (a callback route is planned in Step 3 of the plan).
   - Category: Business and pages. App icon: the Sambhaal mark.
   - Save. Copy the **App ID**. Click **Show** next to App Secret and keep it for step 6 (do not paste it into chat).

## 2. Add WhatsApp

1. App dashboard → **Add product** → **WhatsApp** → Set up → select the Sambhaal business portfolio.
2. WhatsApp → **API Setup**: Meta creates a test WABA and test number. Ignore it for production; it is only for quick checks.
3. WhatsApp → API Setup → **Add phone number** → enter the display name (must follow Meta's display-name rules, e.g. "Sambhaal") and category → verify the number by SMS or voice code.
4. Copy the **Phone number ID** and **WhatsApp Business Account ID** shown under API Setup.

## 3. Permanent access token (System User)

Temporary tokens from API Setup expire in ~24 h. Use a System User token instead.

1. business.facebook.com → Settings → Users → **System users** → Add → name `sambhaal-whatsapp`, role **Admin**.
2. **Assign assets** → Apps → Sambhaal → Full control. Then WhatsApp accounts → your WABA → Full control.
3. **Generate new token** → app Sambhaal → expiry **Never** → permissions: `whatsapp_business_management`, `whatsapp_business_messaging` (add `business_management` only if the screen requires it) → Generate. Copy the token once; you will paste it into Sambhaal in step 7.

## 4. Payment method and currency (deadline 31 Dec 2026)

1. WhatsApp Manager (business.facebook.com → WhatsApp accounts → your WABA → **WhatsApp Manager**) → Overview → **Add payment method**.
2. Make sure the account's billing currency is **INR**. Meta's pricing page says India WABAs not billing in INR by 31 Dec 2026 stop delivering messages on 1 Jan 2027. If the currency is wrong or not editable, tell Claude what the screen shows.

## 5. Webhook

1. Generate a long random verify token yourself (e.g. a password manager's 32-character generator). Keep it for step 6.
2. App dashboard → WhatsApp → **Configuration** → Webhook → Edit:
   - Callback URL: `https://sambhaalhub.com/api/webhooks/whatsapp`
   - Verify token: the value from 5.1
   - Click **Verify and save**. This only succeeds after step 6 is live on Railway; if it fails, do step 6 first and retry.
3. Webhook fields → **Subscribe** to: `messages`, `message_template_status_update`, `template_category_update`, `account_update`, `phone_number_quality_update`.

## 6. Railway variables (you paste the values)

Railway → project **endearing-creation** → the Sambhaal service → **Variables**. First look at what already exists and tell Claude the **names** (not values) of any that are set.

| Variable | Value | Notes |
|---|---|---|
| `PORTAL_CREDENTIALS_KEY` | 32+ random characters | **Check first.** If it is already set, do not change it. If missing, set it **before** the security fixes are merged: after the fix, production refuses to save new secrets with the public fallback key. Existing rows stay readable. |
| `AUTH_SESSION_SECRET` | 32+ random characters | **Check first.** If neither this nor `PORTAL_CREDENTIALS_KEY` was set, login cookies were signed with a public string. Setting it logs everyone out once. |
| `META_APP_ID` | App ID from 1.3 | |
| `META_APP_SECRET` | App Secret from 1.3 | |
| `WHATSAPP_APP_SECRET` | same App Secret | used for webhook signatures |
| `WHATSAPP_WEBHOOK_VERIFY_TOKEN` | token from 5.1 | |
| `WHATSAPP_CLOUD_REGISTER_PIN` | 6 digits you choose | becomes the number's two-step PIN; store it in your password manager |
| `WHATSAPP_GRAPH_VERSION` | leave unset (code defaults to v25.0) | if it is set to `v21.0`, delete it: v21.0 stops working on 21 Jan 2027 |
| `COMMUNICATIONS_PROVIDER_MODE` | `live` | probably already set; production refuses to boot otherwise |
| `ENABLE_COMM_DISPATCH_LOOP` | `1` | runs scheduled/queued campaigns on Railway |
| `WHATSAPP_EMBEDDED_SIGNUP_CONFIG_ID` | leave unset for now | only needed for dealer self-signup (Option B) |

Railway redeploys on variable change. That restart is your action; Claude does not trigger deploys.

## 7. Connect the sambhaalhub workspace

After the security-fix branch is merged and live (Naman's call):
1. Log in to https://sambhaalhub.com as an admin of the `sambhaalhub` workspace → WhatsApp → **Advanced / Support — manual Cloud API credentials**.
2. Paste: Access token (step 3), Phone number ID and WABA ID (step 2.4), display number. Leave App secret and verify token blank (platform values are used). Mode **live** → Save.
3. Click **Test connection**, then tell Claude. Claude will then subscribe the app to the WABA, register the number and sync templates, and report each result.

No message is sent to anyone until you approve the one-number live test.

## 8. Templates

WhatsApp Manager → **Message templates** → create at least one **Utility** template in English (e.g. `sambhaal_test_update`, body "Hi {{1}}, this is a test message from Sambhaal."). Wait for **Approved**. Marketing templates for dealer campaigns can follow.

## Checkpoints that need you

| Checkpoint | Why Claude can't do it |
|---|---|
| Developer account security hold | Meta account security |
| App Secret, System User token, PIN, verify token | secrets: you paste them |
| Phone number OTP | goes to your phone |
| Payment method / currency | financial |
| Railway variables + restart | production deploy rule |
| Business Verification / App Review | only needed later for Option B |

Sources: Meta Graph API versions page; WhatsApp pricing page (INR deadline, per-message pricing); Embedded Signup overview and Tech Provider onboarding pages (developers.facebook.com), read 2026-12-17.
