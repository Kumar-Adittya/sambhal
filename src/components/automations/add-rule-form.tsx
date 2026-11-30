"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  AUTOMATION_CATEGORIES,
  STANDARD_AUTOMATION_TEMPLATES,
  type AutomationRuleTemplate,
} from "@/lib/automation-templates";

export function AddAutomationRuleForm({
  installedKeys,
}: {
  installedKeys: string[];
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<"template" | "custom">("template");
  const [selectedKey, setSelectedKey] = useState(
    STANDARD_AUTOMATION_TEMPLATES.find((t) => !installedKeys.includes(t.key))?.key ||
      STANDARD_AUTOMATION_TEMPLATES[0].key,
  );

  const available = useMemo(
    () => STANDARD_AUTOMATION_TEMPLATES.filter((t) => !installedKeys.includes(t.key)),
    [installedKeys],
  );

  const selected: AutomationRuleTemplate | undefined =
    STANDARD_AUTOMATION_TEMPLATES.find((t) => t.key === selectedKey) || available[0];

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <Button
          type="button"
          size="sm"
          variant={mode === "template" ? "default" : "outline"}
          onClick={() => setMode("template")}
        >
          From template
        </Button>
        <Button
          type="button"
          size="sm"
          variant={mode === "custom" ? "default" : "outline"}
          onClick={() => setMode("custom")}
        >
          Custom rule
        </Button>
      </div>

      {mode === "template" ? (
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="template_key">Rule template</Label>
            <select
              id="template_key"
              value={selectedKey}
              onChange={(e) => setSelectedKey(e.target.value)}
              className="flex h-10 w-full rounded-md border border-[var(--border)] bg-card px-3 text-sm"
              disabled={available.length === 0}
            >
              {AUTOMATION_CATEGORIES.map((cat) => {
                const opts = available.filter((t) => t.category === cat.id);
                if (!opts.length) return null;
                return (
                  <optgroup key={cat.id} label={cat.label}>
                    {opts.map((t) => (
                      <option key={t.key} value={t.key}>
                        {t.name}
                      </option>
                    ))}
                  </optgroup>
                );
              })}
            </select>
            {available.length === 0 && (
              <p className="text-xs text-[var(--muted-foreground)]">
                All standard templates are already listed. Toggle them on/off below.
              </p>
            )}
          </div>

          {selected && available.length > 0 && (
            <div className="rounded-lg border border-[var(--border)] bg-[var(--muted)] p-3 text-sm">
              <p className="font-medium">{selected.name}</p>
              <p className="mt-1 text-[var(--muted-foreground)]">{selected.description}</p>
              <dl className="mt-3 space-y-1 text-xs text-[var(--muted-foreground)]">
                <div>
                  <span className="font-medium text-[var(--foreground)]">When: </span>
                  {selected.when_it_runs}
                </div>
                <div>
                  <span className="font-medium text-[var(--foreground)]">Does: </span>
                  {selected.what_it_does}
                </div>
                <div>
                  <span className="font-medium text-[var(--foreground)]">Trigger: </span>
                  {selected.trigger_key} · wait {selected.wait_hours}h · {selected.channel}
                </div>
              </dl>
              <p className="mt-3 rounded-md bg-white/80 p-2 text-xs italic text-[var(--foreground)]">
                “{selected.sample_message}”
              </p>
            </div>
          )}

          <Button
            type="button"
            disabled={pending || available.length === 0}
            onClick={() =>
              start(async () => {
                setError(null);
                const res = await fetch("/api/automations", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ template_key: selectedKey }),
                });
                const data = await res.json().catch(() => ({}));
                if (!res.ok) {
                  setError(typeof data.error === "string" ? data.error : "Could not add rule");
                  return;
                }
                router.refresh();
              })
            }
          >
            {pending ? "Adding…" : "Add standard rule"}
          </Button>
        </div>
      ) : (
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            start(async () => {
              setError(null);
              const res = await fetch("/api/automations", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  name: fd.get("name"),
                  trigger_key: fd.get("trigger_key"),
                  wait_hours: Number(fd.get("wait_hours") || 24),
                  template_name: fd.get("template_name"),
                  description: fd.get("description"),
                  channel: fd.get("channel"),
                }),
              });
              const data = await res.json().catch(() => ({}));
              if (!res.ok) {
                setError(typeof data.error === "string" ? data.error : "Could not create rule");
                return;
              }
              router.refresh();
              e.currentTarget.reset();
            });
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="name">Name</Label>
            <Input id="name" name="name" required placeholder="My custom follow-up" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="trigger_key">Trigger</Label>
            <select
              id="trigger_key"
              name="trigger_key"
              className="flex h-10 w-full rounded-md border border-[var(--border)] bg-card px-3 text-sm"
            >
              {STANDARD_AUTOMATION_TEMPLATES.map((t) => (
                <option key={t.key} value={t.trigger_key}>
                  {t.trigger_key} — {t.name}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="wait_hours">Wait hours</Label>
            <Input id="wait_hours" name="wait_hours" type="number" defaultValue={24} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="template_name">WhatsApp / message template</Label>
            <Input id="template_name" name="template_name" placeholder="wa_custom_v1" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="channel">Channel</Label>
            <select
              id="channel"
              name="channel"
              className="flex h-10 w-full rounded-md border border-[var(--border)] bg-card px-3 text-sm"
              defaultValue="whatsapp"
            >
              <option value="whatsapp">WhatsApp</option>
              <option value="email">Email</option>
              <option value="internal">Internal alert</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="description">Description</Label>
            <Input id="description" name="description" placeholder="What this rule does" />
          </div>
          <Button type="submit" disabled={pending}>
            {pending ? "Creating…" : "Create custom rule"}
          </Button>
        </form>
      )}

      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
