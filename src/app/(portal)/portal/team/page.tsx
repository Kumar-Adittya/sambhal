import Link from "next/link";
import { redirect } from "next/navigation";
import { canAccessModule, getEffectiveModuleAccess } from "@/lib/access/acl";
import { getDealerContext } from "@/lib/session";
import { listTeamMembers } from "@/lib/team/members";
import { TeamMembersPanel } from "./team-members-panel";

export default async function TeamPage() {
  const { account, user } = await getDealerContext();
  if (user.role === "agent") {
    redirect("/portal/inbox");
  }
  const modules = await getEffectiveModuleAccess({
    accountId: account.id,
    userId: user.id,
    role: user.role,
  });
  if (!canAccessModule(modules, "team")) {
    redirect("/portal/settings");
  }

  const members = await listTeamMembers(account.id);

  return (
    <div className="space-y-6 animate-rise">
      <div>
        <p className="text-xs font-medium uppercase tracking-wide text-[var(--muted-foreground)]">
          WhatsApp · Settings
        </p>
        <h1 className="font-display text-3xl text-[var(--foreground)]">Team</h1>
        <p className="text-[var(--muted-foreground)]">
          Add owners or agents. Owners can deactivate any owner or agent (except themselves). Use
          Modules on agents to choose what they can open — within what Super Admin granted this
          dealership.
        </p>
        <p className="mt-2 text-sm">
          <Link href="/portal/settings?section=whatsapp" className="text-[var(--primary)] underline">
            ← WhatsApp & messaging settings
          </Link>
        </p>
      </div>
      <TeamMembersPanel
        initialMembers={members.map((m) => ({
          id: m.id,
          email: m.email,
          name: m.name,
          role: m.role,
          active: m.active,
          is_routing_agent: m.is_routing_agent,
          agent_availability: m.agent_availability,
        }))}
        currentUserId={user.id}
      />
    </div>
  );
}
