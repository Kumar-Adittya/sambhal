import { NextResponse } from "next/server";
import { ensureSeeded, sqlOne } from "@/lib/db";
import { getApiDealerContext } from "@/lib/session";
import {
  setAgentAvailability,
  type AgentAvailability,
} from "@/lib/whatsapp/agent-routing";

const ALLOWED: AgentAvailability[] = [
  "available",
  "busy",
  "lunch_break",
  "on_leave",
  "checked_out",
];

export async function GET() {
  await ensureSeeded();
  const ctx = await getApiDealerContext();
  if (!ctx.ok) return ctx.response;
  const { account, user } = ctx;
  const row = await sqlOne<{
    id: string;
    name: string;
    agent_availability: AgentAvailability;
    is_routing_agent: boolean;
  }>(
    `select id, name,
            coalesce(agent_availability,'available') as agent_availability,
            coalesce(is_routing_agent,true) as is_routing_agent
     from portal_users where account_id=$1 and id=$2`,
    [account.id, user.id],
  );
  return NextResponse.json({
    availability: row?.agent_availability || "available",
    is_routing_agent: row?.is_routing_agent ?? true,
    name: row?.name || user.name,
  });
}

export async function PATCH(request: Request) {
  await ensureSeeded();
  const ctx = await getApiDealerContext();
  if (!ctx.ok) return ctx.response;
  const { account, user } = ctx;
  const body = (await request.json().catch(() => ({}))) as { availability?: string };
  const availability = String(body.availability || "") as AgentAvailability;
  if (!ALLOWED.includes(availability)) {
    return NextResponse.json({ error: "invalid_availability" }, { status: 400 });
  }
  const row = await setAgentAvailability(account.id, user.id, availability);
  return NextResponse.json({ ok: true, agent: row, availability });
}
