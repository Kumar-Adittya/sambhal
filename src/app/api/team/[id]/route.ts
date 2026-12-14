import { NextResponse } from "next/server";
import { ensureSeeded } from "@/lib/db";
import { getApiDealerContext } from "@/lib/session";
import { updateTeamAgent } from "@/lib/team/agents";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  await ensureSeeded();
  const ctx = await getApiDealerContext();
  if (!ctx.ok) return ctx.response;
  const { account, user } = ctx;
  const { id } = await context.params;
  const body = (await request.json().catch(() => ({}))) as {
    name?: string;
    active?: boolean;
    is_routing_agent?: boolean;
    agent_availability?: string;
    password?: string;
  };

  const result = await updateTeamAgent({
    accountId: account.id,
    agentId: id,
    actorUserId: user.id,
    patch: {
      name: body.name,
      active: body.active,
      is_routing_agent: body.is_routing_agent,
      agent_availability: body.agent_availability,
      password: body.password,
    },
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }
  return NextResponse.json({ ok: true, agent: result.agent });
}
