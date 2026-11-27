import { AddAutomationRuleForm } from "@/components/automations/add-rule-form";
import { ExecutionExplainedList } from "@/components/automations/execution-explained";
import { AutomationRulesList } from "@/components/automations/rules-list";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { STANDARD_AUTOMATION_TEMPLATES } from "@/lib/automation-templates";
import {
  ensureStandardAutomationRules,
  seedDemoAutomationLogs,
} from "@/lib/automation-install";
import { getAutomationLogs, getAutomationRules } from "@/lib/queries";
import { getDealerContext } from "@/lib/session";

export default async function AutomationsPage() {
  const { account } = await getDealerContext();
  await ensureStandardAutomationRules(account.id);
  await seedDemoAutomationLogs(account.id);

  const [rules, logs] = await Promise.all([
    getAutomationRules(account.id),
    getAutomationLogs(account.id),
  ]);

  const enabledCount = rules.filter((r) => r.enabled).length;

  return (
    <div className="space-y-6 animate-rise">
      <div>
        <h1 className="font-display text-3xl text-[var(--ink)]">Automations</h1>
        <p className="text-[var(--muted)]">
          Standard follow-up rules for leads, WhatsApp, visits, callbacks, quotations, inventory,
          campaigns, and conversions. {enabledCount}/{rules.length} enabled.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            label: "Standard templates",
            value: String(STANDARD_AUTOMATION_TEMPLATES.length),
          },
          { label: "Installed rules", value: String(rules.length) },
          { label: "Enabled", value: String(enabledCount) },
          { label: "Recent runs", value: String(logs.length) },
        ].map((stat) => (
          <Card key={stat.label}>
            <CardContent className="p-4">
              <p className="text-xs uppercase tracking-wide text-[var(--muted)]">{stat.label}</p>
              <p className="mt-1 font-display text-2xl text-[var(--brand)]">{stat.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Standard rule listing</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="mb-4 text-sm text-[var(--muted)]">
              Click a rule for the explained view (when it runs, what it does, steps). Toggle to
              enable or disable without deleting.
            </p>
            <AutomationRulesList rules={rules} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Add rule</CardTitle>
          </CardHeader>
          <CardContent>
            <AddAutomationRuleForm
              installedKeys={rules.map((r) => r.template_key).filter(Boolean) as string[]}
            />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Execution log — explained view</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="mb-4 text-sm text-[var(--muted)]">
            Each run expands into a plain-language explanation: trigger, steps taken, message
            preview, and recommended next action.
          </p>
          <ExecutionExplainedList logs={logs} />
        </CardContent>
      </Card>
    </div>
  );
}
