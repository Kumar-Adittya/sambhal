import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getDealerContext } from "@/lib/session";
import { getAutomationLogs, getAutomationRules } from "@/lib/queries";
import { formatDateTime } from "@/lib/utils";
import { ApiForm, StatusAction } from "@/components/portal/forms";

export default async function AutomationsPage() {
  const { account } = await getDealerContext();
  const [rules, logs] = await Promise.all([
    getAutomationRules(account.id),
    getAutomationLogs(account.id),
  ]);

  return (
    <div className="space-y-6 animate-rise">
      <div>
        <h1 className="font-display text-3xl text-[var(--ink)]">Automations</h1>
        <p className="text-[var(--muted)]">Follow-up rules that run via n8n webhooks.</p>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Rules</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {rules.length === 0 ? (
              <p className="text-sm text-[var(--muted)]">No automation rules yet.</p>
            ) : (
              rules.map((r) => (
                <div
                  key={r.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--line)] p-4"
                >
                  <div>
                    <p className="font-medium">{r.name}</p>
                    <p className="text-sm text-[var(--muted)]">
                      Trigger: {r.trigger_key} · wait {r.wait_hours}h
                      {r.template_name ? ` · ${r.template_name}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone={r.enabled ? "success" : "default"}>
                      {r.enabled ? "on" : "off"}
                    </Badge>
                    <StatusAction
                      action="/api/automations"
                      body={{ id: r.id, enabled: !r.enabled }}
                      label={r.enabled ? "Disable" : "Enable"}
                      variant="outline"
                    />
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Add rule</CardTitle>
          </CardHeader>
          <CardContent>
            <ApiForm action="/api/automations" method="POST" submitLabel="Create rule">
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <Label htmlFor="name">Name</Label>
                  <Input id="name" name="name" required placeholder="Lead follow-up" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="trigger_key">Trigger</Label>
                  <select
                    id="trigger_key"
                    name="trigger_key"
                    className="flex h-10 w-full rounded-md border border-[var(--line)] bg-white px-3 text-sm"
                  >
                    <option value="lead_created">lead_created</option>
                    <option value="visit_completed">visit_completed</option>
                    <option value="quotation_sent">quotation_sent</option>
                    <option value="callback_pending">callback_pending</option>
                    <option value="no_reply">no_reply</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="wait_hours">Wait hours</Label>
                  <Input id="wait_hours" name="wait_hours" type="number" defaultValue={24} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="template_name">Template</Label>
                  <Input id="template_name" name="template_name" placeholder="wa_followup_v1" />
                </div>
              </div>
            </ApiForm>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Recent executions</CardTitle>
        </CardHeader>
        <CardContent>
          {logs.length === 0 ? (
            <p className="text-sm text-[var(--muted)]">No execution logs yet.</p>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Rule</th>
                    <th>Status</th>
                    <th>Detail</th>
                    <th>When</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.map((l) => (
                    <tr key={l.id}>
                      <td>{l.rule_name || "—"}</td>
                      <td>
                        <Badge tone={l.status === "success" ? "success" : "warning"}>
                          {l.status}
                        </Badge>
                      </td>
                      <td>{l.detail || "—"}</td>
                      <td>{formatDateTime(l.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
