import { NextResponse } from "next/server";
import { ensureSeeded } from "@/lib/db";
import { getApiTenantAdminContext } from "@/lib/session";
import { updateTeamMember } from "@/lib/team/members";
import type { AgentAvailability } from "@/lib/whatsapp/agent-routing";

/** PATCH /api/team/:id — same updates as PATCH /api/team with userId. */
export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  await ensureSeeded();
  const ctx = await getApiTenantAdminContext();
  if (!ctx.ok) return ctx.response;
  const { id } = await context.params;
  const body = (await request.json().catch(() => ({}))) as {
    name?: string;
    active?: boolean;
    isRoutingAgent?: boolean;
    is_routing_agent?: boolean;
    availability?: AgentAvailability;
    agent_availability?: AgentAvailability;
    password?: string;
  };

  const result = await updateTeamMember({
    accountId: ctx.account.id,
    userId: id,
    actorUserId: ctx.user.id,
    name: body.name,
    active: body.active,
    isRoutingAgent:
      typeof body.isRoutingAgent === "boolean"
        ? body.isRoutingAgent
        : typeof body.is_routing_agent === "boolean"
          ? body.is_routing_agent
          : undefined,
    availability: body.availability || body.agent_availability,
    password: body.password,
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }
  return NextResponse.json({ ok: true, member: result.member });
}
