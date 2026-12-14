import { NextResponse } from "next/server";
import { ensureSeeded } from "@/lib/db";
import { getApiDealerContext } from "@/lib/session";
import { requireFeature } from "@/lib/billing/feature-governance";
import { generateBotReply, getBotConfig, updateBotConfig } from "@/lib/whatsapp/bot";
import {
  ensureRoutingConfig,
  listEligibleAgents,
  setAgentAvailability,
  updateRoutingConfig,
  type AgentAvailability,
  type RoutingStrategy,
} from "@/lib/whatsapp/agent-routing";

export async function GET() {
  await ensureSeeded();
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account } = _apiCtx;
  const [config, routing, agents] = await Promise.all([
    getBotConfig(account.id),
    ensureRoutingConfig(account.id),
    listEligibleAgents(account.id),
  ]);
  return NextResponse.json({
    config: config
      ? {
          ...config,
          // never expose secrets
        }
      : null,
    routing,
    eligible_agents: agents,
  });
}

export async function PATCH(request: Request) {
  await ensureSeeded();
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account, user } = _apiCtx;
  const body = (await request.json()) as Record<string, unknown>;
  const section = String(body.section || "bot");

  if (section === "availability") {
    const availability = String(body.availability || "") as AgentAvailability;
    const allowed = ["available", "busy", "lunch_break", "on_leave", "checked_out"];
    if (!allowed.includes(availability)) {
      return NextResponse.json({ error: "invalid_availability" }, { status: 400 });
    }
    const target = body.user_id ? String(body.user_id) : user.id;
    const row = await setAgentAvailability(account.id, target, availability);
    return NextResponse.json({ ok: true, agent: row });
  }

  if (section === "routing") {
    if (user.role === "agent") {
      return NextResponse.json({ error: "forbidden" }, { status: 403 });
    }
    const hoursRaw = body.working_hours;
    const workingHours =
      hoursRaw && typeof hoursRaw === "object"
        ? {
            start: String((hoursRaw as { start?: string }).start || "09:00"),
            end: String((hoursRaw as { end?: string }).end || "19:00"),
            days: Array.isArray((hoursRaw as { days?: unknown }).days)
              ? ((hoursRaw as { days: unknown[] }).days
                  .map((d) => Number(d))
                  .filter((d) => d >= 0 && d <= 6) as number[])
              : [1, 2, 3, 4, 5, 6],
          }
        : undefined;
    const row = await updateRoutingConfig(account.id, {
      strategy: body.strategy ? (String(body.strategy) as RoutingStrategy) : undefined,
      fallback_message:
        body.fallback_message !== undefined
          ? body.fallback_message
            ? String(body.fallback_message)
            : null
          : undefined,
      notify_admin_on_queue:
        typeof body.notify_admin_on_queue === "boolean"
          ? body.notify_admin_on_queue
          : undefined,
      timezone: body.timezone ? String(body.timezone) : undefined,
      working_hours_enabled:
        typeof body.working_hours_enabled === "boolean"
          ? body.working_hours_enabled
          : undefined,
      working_hours: workingHours,
      outside_hours_message:
        body.outside_hours_message !== undefined
          ? body.outside_hours_message
            ? String(body.outside_hours_message)
            : null
          : undefined,
    });
    return NextResponse.json({ ok: true, routing: row });
  }

  const gate = await requireFeature(account.id, "whatsapp_bot");
  // Phase 9: enforce entitlements for all tenants including demo (overrides + suspension).
  if (!gate.allowed) {
    return NextResponse.json(gate, { status: 402 });
  }

  const config = await updateBotConfig(account.id, {
    enabled: typeof body.enabled === "boolean" ? body.enabled : undefined,
    preferred_language: body.preferred_language ? String(body.preferred_language) : undefined,
    tone: body.tone ? String(body.tone) : undefined,
    greeting_style:
      body.greeting_style !== undefined
        ? body.greeting_style
          ? String(body.greeting_style)
          : null
        : undefined,
    business_introduction:
      body.business_introduction !== undefined
        ? body.business_introduction
          ? String(body.business_introduction)
          : null
        : undefined,
    brand_information:
      body.brand_information !== undefined
        ? body.brand_information
          ? String(body.brand_information)
          : null
        : undefined,
    projects_context:
      body.projects_context !== undefined
        ? body.projects_context
          ? String(body.projects_context)
          : null
        : undefined,
    business_location:
      body.business_location !== undefined
        ? body.business_location
          ? String(body.business_location)
          : null
        : undefined,
    escalation_rules:
      body.escalation_rules !== undefined
        ? body.escalation_rules
          ? String(body.escalation_rules)
          : null
        : undefined,
    site_visit_instructions:
      body.site_visit_instructions !== undefined
        ? body.site_visit_instructions
          ? String(body.site_visit_instructions)
          : null
        : undefined,
    contact_details:
      body.contact_details !== undefined
        ? body.contact_details
          ? String(body.contact_details)
          : null
        : undefined,
    instruction_prompt:
      body.instruction_prompt !== undefined
        ? body.instruction_prompt
          ? String(body.instruction_prompt)
          : null
        : undefined,
    model_name: body.model_name ? String(body.model_name) : undefined,
    max_tokens_per_reply:
      body.max_tokens_per_reply != null ? Number(body.max_tokens_per_reply) : undefined,
    monthly_token_budget:
      body.monthly_token_budget != null ? Number(body.monthly_token_budget) : undefined,
    rate_limit_per_minute:
      body.rate_limit_per_minute != null ? Number(body.rate_limit_per_minute) : undefined,
  });

  return NextResponse.json({ ok: true, config });
}

export async function POST(request: Request) {
  await ensureSeeded();
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account } = _apiCtx;
  const body = (await request.json()) as Record<string, unknown>;

  if (!body.conversation_id || !body.message) {
    return NextResponse.json({ error: "conversation_id and message required" }, { status: 400 });
  }

  const result = await generateBotReply({
    accountId: account.id,
    accountSlug: account.slug,
    conversationId: String(body.conversation_id),
    leadId: body.lead_id ? String(body.lead_id) : null,
    customerText: String(body.message),
  });

  return NextResponse.json(result);
}
