"use client";

import { useMemo, useState } from "react";
import { AutomationToggle } from "@/app/(portal)/portal/automations/automation-toggle";
import { Badge } from "@/components/ui/badge";
import {
  AUTOMATION_CATEGORIES,
  getAutomationTemplate,
} from "@/lib/automation-templates";

type Rule = {
  id: string;
  name: string;
  trigger_key: string;
  wait_hours: number;
  template_name: string | null;
  enabled: boolean;
  template_key: string | null;
  category: string | null;
  description: string | null;
  channel: string | null;
  max_attempts: number;
  stop_on: string[] | null;
  config: Record<string, unknown> | null;
};

export function AutomationRulesList({
  rules,
  hideCategoryChips = false,
}: {
  rules: Rule[];
  hideCategoryChips?: boolean;
}) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [category, setCategory] = useState<string>("all");

  const filtered = useMemo(() => {
    if (hideCategoryChips || category === "all") return rules;
    return rules.filter((r) => (r.category || "general") === category);
  }, [rules, category, hideCategoryChips]);

  const categories = [
    { id: "all", label: "All" },
    ...AUTOMATION_CATEGORIES,
  ];

  if (!rules.length) {
    return <p className="text-sm text-[var(--muted-foreground)]">No automation rules yet.</p>;
  }

  return (
    <div className="space-y-4">
      {!hideCategoryChips && (
        <div className="flex flex-wrap gap-2">
          {categories.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCategory(c.id)}
              className={`rounded-md border px-3 py-1.5 text-xs ${
                category === c.id
                  ? "border-[var(--primary)] bg-[var(--brand-soft)] text-[var(--primary)]"
                  : "border-[var(--border)] text-[var(--muted-foreground)]"
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
      )}

      <div className="space-y-3">
        {filtered.map((r) => {
          const template = r.template_key ? getAutomationTemplate(r.template_key) : null;
          const open = openId === r.id;
          return (
            <div key={r.id} className="rounded-lg border border-[var(--border)] p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <button
                  type="button"
                  className="min-w-0 flex-1 text-left"
                  onClick={() => setOpenId(open ? null : r.id)}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-medium">{r.name}</p>
                    {r.template_key && <Badge>standard</Badge>}
                    <Badge tone={r.enabled ? "success" : "default"}>
                      {r.enabled ? "on" : "off"}
                    </Badge>
                  </div>
                  <p className="mt-1 text-sm text-[var(--muted-foreground)]">
                    {r.description || template?.description || "Custom automation rule"}
                  </p>
                  <p className="mt-1 text-xs text-[var(--muted-foreground)]">
                    Trigger: {r.trigger_key} · wait {r.wait_hours}h
                    {r.channel ? ` · ${r.channel}` : ""}
                    {r.template_name ? ` · msg ${r.template_name}` : ""}
                  </p>
                </button>
                <AutomationToggle id={r.id} enabled={r.enabled} />
              </div>

              {open && (
                <div className="mt-4 space-y-3 rounded-md border border-[var(--border)] bg-[var(--muted)] p-3 text-sm">
                  <div>
                    <p className="text-xs font-medium text-[var(--muted-foreground)]">When it runs</p>
                    <p className="mt-1">
                      {template?.when_it_runs ||
                        String(r.config?.when_it_runs || "On the configured trigger.")}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-[var(--muted-foreground)]">What it does</p>
                    <p className="mt-1">
                      {template?.what_it_does ||
                        String(r.config?.what_it_does || r.description || "—")}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-[var(--muted-foreground)]">
                      Explained steps
                    </p>
                    <ol className="mt-2 list-decimal space-y-1 pl-4">
                      {(
                        template?.explanation_steps ||
                        (Array.isArray(r.config?.explanation_steps)
                          ? (r.config?.explanation_steps as string[])
                          : ["Trigger fires", "Checks stop conditions", "Sends message / alert"])
                      ).map((step) => (
                        <li key={step}>{step}</li>
                      ))}
                    </ol>
                  </div>
                  {(template?.sample_message ||
                    (typeof r.config?.sample_message === "string" && r.config.sample_message)) && (
                    <div>
                      <p className="text-xs font-medium text-[var(--muted-foreground)]">
                        Sample message
                      </p>
                      <p className="mt-1 italic">
                        {template?.sample_message || String(r.config?.sample_message || "")}
                      </p>
                    </div>
                  )}
                  <p className="text-xs text-[var(--muted-foreground)]">
                    Stops on: {(r.stop_on || template?.stop_on || []).join(", ") || "—"} · max
                    attempts {r.max_attempts || template?.max_attempts || 1}
                  </p>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
