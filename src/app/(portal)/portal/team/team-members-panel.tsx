"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AgentAccessEditor } from "@/components/portal/agent-access-editor";

type Member = {
  id: string;
  email: string;
  name: string;
  role: "dealer_admin" | "agent";
  active: boolean;
  is_routing_agent: boolean;
  agent_availability: string;
};

export function TeamMembersPanel({
  initialMembers,
  currentUserId,
}: {
  initialMembers: Member[];
  currentUserId: string;
}) {
  const [members, setMembers] = useState(initialMembers);
  const [accessFor, setAccessFor] = useState<Member | null>(null);
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [routing, setRouting] = useState(true);

  function createAgent(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    setError(null);
    startTransition(async () => {
      const res = await fetch("/api/team", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-requested-with": "sambhal",
        },
        body: JSON.stringify({ name, email, password, isRoutingAgent: routing }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(typeof data.error === "string" ? data.error : "Create failed");
        return;
      }
      setMembers((prev) => [...prev, data.member as Member]);
      setName("");
      setEmail("");
      setPassword("");
      setMessage(`Created ${data.member.email} — they can sign in now.`);
    });
  }

  function patchMember(userId: string, patch: Record<string, unknown>) {
    setMessage(null);
    setError(null);
    startTransition(async () => {
      const res = await fetch("/api/team", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-requested-with": "sambhal",
        },
        body: JSON.stringify({ userId, ...patch }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(typeof data.error === "string" ? data.error : "Update failed");
        return;
      }
      setMembers((prev) => prev.map((m) => (m.id === userId ? (data.member as Member) : m)));
      setMessage("Updated.");
    });
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>Add agent</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={createAgent} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="agent_name">Name</Label>
              <Input
                id="agent_name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="agent_email">Email</Label>
              <Input
                id="agent_email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="agent_password">Temp password</Label>
              <Input
                id="agent_password"
                type="password"
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
            <label className="flex items-center gap-2 text-sm text-[var(--muted-foreground)]">
              <input
                type="checkbox"
                checked={routing}
                onChange={(e) => setRouting(e.target.checked)}
              />
              Include in WhatsApp inbox routing
            </label>
            {error ? <p className="text-sm text-red-600">{error}</p> : null}
            {message ? <p className="text-sm text-emerald-700">{message}</p> : null}
            <Button type="submit" disabled={pending}>
              {pending ? "Saving…" : "Create agent"}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Members</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          {members.length === 0 ? (
            <p className="text-[var(--muted-foreground)]">No members yet.</p>
          ) : (
            members.map((m) => (
              <div
                key={m.id}
                className="rounded-md border border-[var(--border)] p-3 space-y-2"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <p className="font-medium text-foreground">{m.name}</p>
                    <p className="text-xs text-[var(--muted-foreground)]">{m.email}</p>
                  </div>
                  <p className="text-xs text-[var(--muted-foreground)]">
                    {m.role === "dealer_admin" ? "Owner" : "Agent"}
                    {m.active ? "" : " · inactive"}
                  </p>
                </div>
                {m.role === "agent" ? (
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={pending}
                      onClick={() =>
                        patchMember(m.id, { isRoutingAgent: !m.is_routing_agent })
                      }
                    >
                      {m.is_routing_agent ? "Routing on" : "Routing off"}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={pending}
                      onClick={() => patchMember(m.id, { active: !m.active })}
                    >
                      {m.active ? "Deactivate" : "Activate"}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={pending}
                      onClick={() => {
                        const next = window.prompt("New temp password (min 8 chars)");
                        if (next) patchMember(m.id, { password: next });
                      }}
                    >
                      Reset password
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={pending}
                      onClick={() => setAccessFor(accessFor?.id === m.id ? null : m)}
                    >
                      {accessFor?.id === m.id ? "Hide modules" : "Modules"}
                    </Button>
                  </div>
                ) : m.id === currentUserId ? (
                  <p className="text-xs text-[var(--muted-foreground)]">You (owner admin)</p>
                ) : null}
                {accessFor?.id === m.id ? (
                  <AgentAccessEditor
                    userId={m.id}
                    agentName={m.name}
                    onClose={() => setAccessFor(null)}
                  />
                ) : null}
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
