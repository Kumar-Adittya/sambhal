import { NextResponse } from "next/server";
import { ensureSeeded } from "@/lib/db";
import { getApiTenantAdminContext } from "@/lib/session";
import { createTeamMember, listTeamMembers, updateTeamMember } from "@/lib/team/members";
import type { AgentAvailability } from "@/lib/whatsapp/agent-routing";

export async function GET() {
  await ensureSeeded();
  const ctx = await getApiTenantAdminContext();
  if (!ctx.ok) return ctx.response;
  const members = await listTeamMembers(ctx.account.id);
  return NextResponse.json({ ok: true, members });
}

export async function POST(request: Request) {
  await ensureSeeded();
  const ctx = await getApiTenantAdminContext();
  if (!ctx.ok) return ctx.response;

  const body = (await request.json().catch(() => ({}))) as {
    name?: string;
    email?: string;
    password?: string;
    role?: string;
    isRoutingAgent?: boolean;
  };

  const roleRaw = String(body.role || "agent");
  const role = roleRaw === "owner" || roleRaw === "dealer_admin" ? "dealer_admin" : "agent";

  const result = await createTeamMember({
    accountId: ctx.account.id,
    name: String(body.name || ""),
    email: String(body.email || ""),
    password: String(body.password || ""),
    role,
    isRoutingAgent: body.isRoutingAgent !== false,
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }
  return NextResponse.json({ ok: true, member: result.member });
}

export async function PATCH(request: Request) {
  await ensureSeeded();
  const ctx = await getApiTenantAdminContext();
  if (!ctx.ok) return ctx.response;

  const body = (await request.json().catch(() => ({}))) as {
    userId?: string;
    name?: string;
    active?: boolean;
    isRoutingAgent?: boolean;
    availability?: AgentAvailability;
    password?: string;
  };

  if (!body.userId) {
    return NextResponse.json({ error: "userId required" }, { status: 400 });
  }

  const result = await updateTeamMember({
    accountId: ctx.account.id,
    userId: String(body.userId),
    actorUserId: ctx.user.id,
    name: body.name,
    active: body.active,
    isRoutingAgent: body.isRoutingAgent,
    availability: body.availability,
    password: body.password,
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }
  return NextResponse.json({ ok: true, member: result.member });
}
