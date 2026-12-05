import { AddAutomationRuleForm } from "@/components/automations/add-rule-form";
import { ExecutionExplainedList } from "@/components/automations/execution-explained";
import { AutomationRulesList } from "@/components/automations/rules-list";
import { ListFilters, ListPagination } from "@/components/portal/list-toolbar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  AUTOMATION_CATEGORIES,
  STANDARD_AUTOMATION_TEMPLATES,
} from "@/lib/automation-templates";
import {
  ensureStandardAutomationRules,
  seedDemoAutomationLogs,
} from "@/lib/automation-install";
import { matchesQuery, paginate, parsePage, spGet } from "@/lib/list-query";
import { listAutomationJobs } from "@/lib/automations/engine";
import {
  planCommunicationJourney,
  summarizeJourneySteps,
} from "@/lib/communications/journey";
import { getAutomationLogs, getAutomationRules } from "@/lib/queries";
import { getDealerContext } from "@/lib/session";
import { AutomationJobsPanel } from "./jobs-panel";

export default async function AutomationsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const q = spGet(sp, "q");
  const category = spGet(sp, "category", "all");
  const enabled = spGet(sp, "enabled", "all");
  const logStatus = spGet(sp, "log_status", "all");
  const { page, pageSize } = parsePage(sp, 10, "page");
  const { page: logPage } = parsePage(sp, 10, "log_page");

  const { account } = await getDealerContext();
  await ensureStandardAutomationRules(account.id);
  await seedDemoAutomationLogs(account.id);

  const [rules, logs, jobs] = await Promise.all([
    getAutomationRules(account.id),
    getAutomationLogs(account.id),
    listAutomationJobs(account.id, 40),
  ]);

  const filteredRules = rules.filter((r) => {
    if (category !== "all" && (r.category || "general") !== category) return false;
    if (enabled === "on" && !r.enabled) return false;
    if (enabled === "off" && r.enabled) return false;
    return matchesQuery([r.name, r.trigger_key, r.description, r.template_key, r.channel], q);
  });
  const rulesPage = paginate(filteredRules, page, pageSize);

  const filteredLogs = logs.filter((l) => {
    if (logStatus !== "all" && l.status !== logStatus) return false;
    return matchesQuery([l.rule_name, l.detail, l.lead_name, l.trigger_event, l.status], q);
  });
  const logsPageData = paginate(filteredLogs, logPage, pageSize);

  const enabledCount = rules.filter((r) => r.enabled).length;
  const welcomePreview = summarizeJourneySteps(
    planCommunicationJourney({
      trigger: "new_property_lead",
      status: "new",
      whatsappConsent: true,
      smsConsent: false,
      emailConsent: false,
      sourceEligible: true,
    }),
  );
  const visitPreview = summarizeJourneySteps(
    planCommunicationJourney({
      trigger: "site_visit_completed",
      status: "new",
      whatsappConsent: false,
      smsConsent: true,
      emailConsent: false,
    }),
  );

  return (
    <div className="space-y-6 animate-rise">
      <div>
        <h1 className="font-display text-3xl text-[var(--foreground)]">Automations</h1>
        <p className="text-[var(--muted-foreground)]">
          Standard follow-up rules for leads, WhatsApp, visits, callbacks, quotations, inventory,
          campaigns, and conversions. {enabledCount}/{rules.length} enabled. Journey plans are
          preview-only until consent and channel send rules allow a message.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Communication journey foundation</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-[var(--muted-foreground)]">
          <p>
            Event-driven planners cover new leads, enquiries, site visits, status changes,
            preference matches, price reductions, and campaign replies. There is no visual journey
            builder yet — plans are generated in code and enforced with consent at send time.
          </p>
          <div>
            <p className="font-medium text-[var(--foreground)]">Example · new lead (WhatsApp consent)</p>
            <ol className="mt-1 list-decimal pl-5">
              {welcomePreview.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
          </div>
          <div>
            <p className="font-medium text-[var(--foreground)]">Example · site visit completed (SMS consent)</p>
            <ol className="mt-1 list-decimal pl-5">
              {visitPreview.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
          </div>
        </CardContent>
      </Card>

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
              <p className="text-xs font-medium text-[var(--muted-foreground)]">{stat.label}</p>
              <p className="mt-1 text-xl font-semibold tracking-tight text-foreground">{stat.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <ListFilters
        action="/portal/automations"
        searchParams={sp}
        searchPlaceholder="Search rules or executions"
        filters={[
          {
            name: "category",
            label: "Category",
            options: [
              { value: "all", label: "All categories" },
              ...AUTOMATION_CATEGORIES.map((c) => ({ value: c.id, label: c.label })),
            ],
          },
          {
            name: "enabled",
            label: "Rule state",
            options: [
              { value: "all", label: "All rules" },
              { value: "on", label: "Enabled" },
              { value: "off", label: "Disabled" },
            ],
          },
          {
            name: "log_status",
            label: "Execution status",
            options: [
              { value: "all", label: "All executions" },
              { value: "success", label: "Success" },
              { value: "simulated", label: "Simulated" },
              { value: "skipped", label: "Skipped" },
              { value: "failed", label: "Failed" },
            ],
          },
        ]}
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Standard rule listing</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-[var(--muted-foreground)]">
              Click a rule for the explained view. Toggle to enable or disable without deleting.
            </p>
            <AutomationRulesList rules={rulesPage.rows} hideCategoryChips />
            <ListPagination
              pathname="/portal/automations"
              searchParams={sp}
              page={rulesPage.page}
              totalPages={rulesPage.totalPages}
              total={rulesPage.total}
              from={rulesPage.from}
              to={rulesPage.to}
            />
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
          <CardTitle>Job queue (DB-backed)</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="mb-3 text-sm text-[var(--muted-foreground)]">
            Triggers enqueue deduplicated jobs with retry/backoff. Demo WhatsApp stays simulated —
            never marked delivered without Meta Cloud API acceptance.
          </p>
          <AutomationJobsPanel jobs={jobs as never} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Execution log — explained view</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-[var(--muted-foreground)]">
            Each run expands into a plain-language explanation: trigger, steps taken, message
            preview, and recommended next action. Errors and retries appear on failed jobs above.
          </p>
          <ExecutionExplainedList logs={logsPageData.rows} />
          <ListPagination
            pathname="/portal/automations"
            searchParams={sp}
            page={logsPageData.page}
            totalPages={logsPageData.totalPages}
            total={logsPageData.total}
            from={logsPageData.from}
            to={logsPageData.to}
            pageKey="log_page"
          />
        </CardContent>
      </Card>
    </div>
  );
}
