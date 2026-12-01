# WhatsApp bot architecture

## Control modes

Conversations use `control_mode`:

| Mode | Behavior |
|---|---|
| `BOT_ACTIVE` | Automated replies may run when bot config is enabled |
| `HUMAN_TAKEOVER` | Bot must not reply; agent owns the thread |

Supporting columns: `takeover_reason`, `takeover_at`, `release_at`. Legacy `status='human'` is treated as takeover.

Handover API (`src/lib/whatsapp/handover.ts`):

- `takeOverConversation` → `HUMAN_TAKEOVER`, assigns agent, writes `conversation_handovers` + inbox note
- `releaseToBot` → `BOT_ACTIVE`, clears takeover fields, logs release
- `conversationAllowsBot` returns false when mode is `HUMAN_TAKEOVER` or status is `human`

## Tenant bot configuration

Table `wa_bot_configs` (one row per `account_id`), managed by `src/lib/whatsapp/bot.ts`:

- Enable flag, preferred language (`auto` / `en` / `hi` / `hinglish`), tone
- Tenant prompt fields: greeting style, business introduction, brand information, projects context, business location, escalation rules, site-visit instructions, contact details, `instruction_prompt` (max 12 000 chars)
- Model settings: `model_provider` (default `openai`), `model_name` (default `gpt-4o-mini`)
- Limits: `max_tokens_per_reply` (default 400), `monthly_token_budget` (default 200 000), `tokens_used_month` + `token_period_ym`, `rate_limit_per_minute` (default 20)

Usage and replies are logged in `wa_bot_logs` (tokens, language, model, simulated flag).

## Inventory as source of truth

`generateBotReply` builds context from live brands, projects, and **active listings** only (titles, BHK, locality/city, price, availability, microsite property URL). System prompt instructs: never invent prices, availability, locations, or project details.

Heuristic demo replies also quote only inventory lines already loaded — they do not fabricate listings.

## OpenAI is optional

- If `OPENAI_API_KEY` is set, the bot may call OpenAI Chat Completions.
- If the key is missing or the call fails, the bot falls back to a deterministic heuristic reply and records `meta.simulated=true` (or a system log on failure).
- **Do not claim production LLM quality** without a configured key and verified traffic.

## Languages

Language detection (when preferred language is `auto`):

- Devanagari → `hi`
- Hinglish keyword heuristics → `hinglish`
- Otherwise → `en`

Replies follow Hindi / English / Hinglish accordingly. Escalation phrases (agent/human/“baat kar”, etc.) set `escalate: true`.

## Token and rate limits

Before generating:

1. Roll monthly token counter when `token_period_ym` changes
2. Reject with `token_budget_exceeded` if over monthly budget
3. Reject with `rate_limited` if `wa_bot_logs` count in the last minute ≥ limit
4. On success, increment `tokens_used_month` by prompt + completion tokens (heuristic path estimates tokens from text length)

## Related

- Cloud API send/receive rules: [`WHATSAPP_INTEGRATION.md`](./WHATSAPP_INTEGRATION.md)
- Agent assignment after escalation: [`AGENT_ROUTING.md`](./AGENT_ROUTING.md)

UI visual redesign for inbox/bot settings is owned by **Naman Rampal / Claude**.
