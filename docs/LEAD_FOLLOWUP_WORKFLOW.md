# Lead follow-up workflow

## Smart follow-ups

`/portal/follow-ups` ranks actionable CRM work using **real signals only**:

- Overdue `follow_up_at`
- Pending follow-ups (due within 24h)
- Today's callbacks (`callback_requests.preferred_at`)
- Hot leads without recent contact
- Leads awaiting customer response
- Upcoming site visits (48h)
- Uncontacted enquiries

Priority score combines stored lead score/label, bucket urgency, and hours since last activity. It is **not** a fabricated AI score.

## Welcome automation

When a new lead arrives from 99acres, Housing, Magicbricks, Justdial, NoBroker, microsite, or manual enquiry:

1. Consent / eligibility checked
2. `lead_created` automation jobs enqueued (deduped)
3. Welcome copy uses:

```
Hello {{customer_name}},

Thank you for your interest in {{property_title}}.

Our property consultant will contact you shortly.

Would you like to schedule a site visit?

Regards,
{{dealer_name}}
```

Outside the 24h messaging window (or when Meta requires templates), dealers should map `template_name` on the rule to an **approved** WhatsApp template in Meta Business Manager. Demo mode never claims template delivery.

## Property recommendations

On `/portal/leads/[id]`, matching inventory is scored from budget, preferred location, property type, bedrooms, and sale/rent preference. Agents can share a microsite URL via WhatsApp only when consent allows; demo shares are simulated.

## Site visits

Creating or completing a visit fires automation triggers. Customer confirmation/reminder WhatsApp is sent only with consent. Agent notifications are always logged internally.

## Analytics

`/portal/whatsapp` shows conversation and message KPIs with **demo vs live separation**. `demo_simulated` counts are never rolled into delivered/read.
