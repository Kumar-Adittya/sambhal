# Meta ads budget and billing (Phase 9F)

## Who pays

The dealer’s connected Meta Ad Account is billed by Meta.

**Sambhal does not collect, hold, or invoice advertising budgets.**

## Storage vs Meta API units

- Sambhal stores major currency units (e.g. `500` INR).
- Marketing API calls send minor units via `toMetaBudgetUnits` (×100).
- No silent FX conversion.

## Controls

- Daily or lifetime budget (not both).
- Campaign-level or ad-set-level budget (`budget_level`).
- Server-side validation before publish.
- Live budget increases require `confirm_budget_increase=true`.
- Publish review shows currency, period, Ad Account, and max configured spend.

## Safety

- Do not silently increase budgets.
- Warn on edits that affect live spend.
- Demo campaigns never create Meta spend.
