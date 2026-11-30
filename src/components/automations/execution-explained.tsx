"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { explainAutomationExecution } from "@/lib/automation-templates";
import { formatDateTime } from "@/lib/utils";

type LogRow = {
  id: string;
  rule_id: string | null;
  status: string;
  detail: string | null;
  created_at: string;
  rule_name: string | null;
  template_key: string | null;
  trigger_event: string | null;
  channel: string | null;
  message_preview: string | null;
  lead_name: string | null;
  next_action: string | null;
  explanation: Record<string, unknown> | null;
};

function toneFor(status: string): "success" | "warning" | "default" {
  if (status === "success" || status === "ok" || status === "simulated") return "success";
  if (status === "skipped" || status === "failed" || status === "error") return "warning";
  return "default";
}

export function ExecutionExplainedList({ logs }: { logs: LogRow[] }) {
  const [openId, setOpenId] = useState<string | null>(logs[0]?.id || null);

  if (!logs.length) {
    return <p className="text-sm text-[var(--muted-foreground)]">No execution logs yet.</p>;
  }

  return (
    <div className="space-y-3">
      {logs.map((log) => {
        const explained = explainAutomationExecution({
          templateKey: log.template_key,
          triggerKey: log.trigger_event,
          status: log.status,
          detail: log.detail,
          leadName: log.lead_name,
          messagePreview: log.message_preview,
        });
        const stored = log.explanation || {};
        const steps =
          (Array.isArray(stored.steps) && (stored.steps as string[])) || explained.steps;
        const open = openId === log.id;

        return (
          <div key={log.id} className="rounded-lg border border-[var(--border)]">
            <button
              type="button"
              className="flex w-full flex-wrap items-center justify-between gap-3 p-4 text-left"
              onClick={() => setOpenId(open ? null : log.id)}
            >
              <div>
                <p className="font-medium">
                  {log.rule_name || explained.title}
                  {log.lead_name ? (
                    <span className="ml-2 text-sm font-normal text-[var(--muted-foreground)]">
                      · {log.lead_name}
                    </span>
                  ) : null}
                </p>
                <p className="text-sm text-[var(--muted-foreground)]">
                  {formatDateTime(log.created_at)}
                  {log.trigger_event ? ` · ${log.trigger_event}` : ""}
                  {log.channel ? ` · ${log.channel}` : ""}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Badge tone={toneFor(log.status)}>{log.status}</Badge>
                <span className="text-xs text-[var(--muted-foreground)]">
                  {open ? "Hide explanation" : "Explained view"}
                </span>
              </div>
            </button>

            {open && (
              <div className="space-y-4 border-t border-[var(--border)] bg-[var(--muted)] p-4">
                <div>
                  <p className="text-xs font-medium text-[var(--muted-foreground)]">What happened</p>
                  <p className="mt-1 text-sm">
                    {String(stored.summary || explained.summary)}
                  </p>
                  {log.detail && (
                    <p className="mt-1 text-sm text-[var(--muted-foreground)]">{log.detail}</p>
                  )}
                </div>

                <div>
                  <p className="text-xs font-medium text-[var(--muted-foreground)]">
                    When this rule runs
                  </p>
                  <p className="mt-1 text-sm">
                    {String(stored.when_it_runs || explained.when_it_runs)}
                  </p>
                </div>

                <div>
                  <p className="mb-2 text-xs font-medium text-[var(--muted-foreground)]">
                    Execution steps
                  </p>
                  <ol className="space-y-2">
                    {steps.map((step, idx) => (
                      <li key={`${log.id}-step-${idx}`} className="flex gap-3 text-sm">
                        <span
                          className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--primary)] text-[10px] font-semibold text-white"
                        >
                          {idx + 1}
                        </span>
                        <span>{step}</span>
                      </li>
                    ))}
                  </ol>
                </div>

                {(log.message_preview || explained.sample_message) && (
                  <div>
                    <p className="text-xs font-medium text-[var(--muted-foreground)]">
                      Message preview
                    </p>
                    <p className="mt-1 rounded-md border border-[var(--border)] bg-white p-3 text-sm italic">
                      {log.message_preview || explained.sample_message}
                    </p>
                  </div>
                )}

                {log.next_action && (
                  <div>
                    <p className="text-xs font-medium text-[var(--muted-foreground)]">Next action</p>
                    <p className="mt-1 text-sm font-medium text-[var(--primary)]">{log.next_action}</p>
                  </div>
                )}

                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setOpenId(null)}
                >
                  Collapse
                </Button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
