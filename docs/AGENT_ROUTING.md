# Agent routing

## Availability states

`portal_users.agent_availability`:

| State | Eligible for auto-assignment? |
|---|---|
| `available` | Yes (if also active routing agent under capacity) |
| `busy` | No |
| `lunch_break` | No |
| `on_leave` | No |
| `checked_out` | No |

Additional routing fields on `portal_users`:

- `routing_weight` (default `1`) — used by weighted strategy
- `max_active_conversations` (default `20`)
- `is_routing_agent` (default `true`)

`setAgentAvailability()` updates availability; `listEligibleAgents()` returns active routing agents who are `available` and under their max active conversation count.

## Strategies

Configured per tenant in `agent_routing_config.strategy` (default `round_robin`):

| Strategy | Selection |
|---|---|
| `round_robin` | Next agent after last `agent_assignment_events` row with strategy `round_robin` |
| `workload` | Lowest `active_count`, then name |
| `weighted` | Random draw proportional to `routing_weight` |
| `manual` | Explicit `agentUserId`; may force-assign even if busy |

Implemented in `src/lib/whatsapp/agent-routing.ts` → `assignConversation()`.

Also configurable: `fallback_message`, `notify_admin_on_queue`, `max_queue_wait_minutes`.

## Queue fallback

When no eligible agents exist:

1. Insert `agent_assignment_events` with `strategy='queue'` and detail `{ reason: "no_eligible_agents" }`
2. Return `{ assigned: false, queued: true, fallback_message, notify_admin }`
3. Default customer-facing fallback: agents busy — will respond shortly

No silent drop of the conversation; audit event is always written.

## Audit events

Table `agent_assignment_events`:

- `account_id`, optional `conversation_id` / `lead_id` / `agent_user_id`
- `strategy` — `round_robin` | `workload` | `weighted` | `manual` | `queue`
- `detail` JSON — e.g. agent name, active count, weight, or queue reason
- `created_at`

Successful assignments also update the conversation: `assigned_to_user_id`, `inbox_status='assigned'`, and status `human` if already in `HUMAN_TAKEOVER`, else `assigned`.

Bot/human control handovers are audited separately in `conversation_handovers` (see [`WHATSAPP_BOT_ARCHITECTURE.md`](./WHATSAPP_BOT_ARCHITECTURE.md)).

## Feature gate

Multi-agent operations relate to plan features `multi_agent` / `max_agents`. Routing tables exist for all tenants; eligibility still depends on active portal users flagged as routing agents.

UI for agent presence / routing screens is owned by **Naman Rampal / Claude**.
