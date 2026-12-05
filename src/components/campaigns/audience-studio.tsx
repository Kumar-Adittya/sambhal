"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";

type Preview = {
  matched: number;
  eligible: number;
  excluded: number;
  sample: { id: string; name: string }[];
  notes: string[];
};

type Segment = {
  id: string;
  name: string;
  filters: unknown;
  created_at: string;
};

const FIELD_OPTIONS = [
  { value: "status", label: "Lead status" },
  { value: "source", label: "Lead source" },
  { value: "location", label: "Preferred location" },
  { value: "property_type", label: "Property type" },
  { value: "budget_min", label: "Budget min" },
  { value: "budget_max", label: "Budget max" },
  { value: "sms_consent", label: "SMS consent" },
  { value: "email_consent", label: "Email consent" },
  { value: "whatsapp_consent", label: "WhatsApp consent" },
];

export function AudienceStudio({
  initialSegments,
}: {
  initialSegments: Segment[];
}) {
  const [channel, setChannel] = useState<"sms" | "email" | "whatsapp">("whatsapp");
  const [match, setMatch] = useState<"and" | "or">("and");
  const [field, setField] = useState("status");
  const [op, setOp] = useState("eq");
  const [value, setValue] = useState("");
  const [segmentName, setSegmentName] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [segments, setSegments] = useState(initialSegments);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const consentField = field.endsWith("_consent");

  function filters() {
    const rules = [];
    if (consentField) {
      rules.push({ field, op: value === "false" ? "is_false" : "is_true" });
    } else if (value.trim()) {
      rules.push({
        field,
        op: ["budget_min", "budget_max", "bhk"].includes(field) ? op : field === "location" ? "ilike" : op,
        value: ["budget_min", "budget_max", "bhk"].includes(field) ? Number(value) : value.trim(),
      });
    }
    return { match, rules };
  }

  async function runPreview() {
    setPending(true);
    setError(null);
    try {
      const res = await fetch("/api/communications/audience", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channel, filters: filters() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(typeof data.error === "string" ? data.error : "Preview failed");
        return;
      }
      setPreview(data as Preview);
    } catch {
      setError("Network error");
    } finally {
      setPending(false);
    }
  }

  async function saveSegment() {
    if (!segmentName.trim()) {
      setError("Segment name is required");
      return;
    }
    setPending(true);
    setError(null);
    try {
      const res = await fetch("/api/communications/segments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: segmentName.trim(), filters: filters() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(typeof data.error === "string" ? data.error : "Could not save segment");
        return;
      }
      if (data.segment) setSegments((prev) => [data.segment as Segment, ...prev]);
      setSegmentName("");
    } catch {
      setError("Network error");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-5">
      <p className="text-sm text-[var(--muted-foreground)]">
        Audiences are built from your CRM leads. Channel eligibility always requires that channel&apos;s
        consent. General lead consent is not enough for promotional SMS, email, or WhatsApp.
      </p>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-1.5">
          <Label htmlFor="aud_channel">Channel</Label>
          <select
            id="aud_channel"
            className="flex h-10 w-full rounded-md border border-[var(--border)] bg-card px-3 text-sm"
            value={channel}
            onChange={(e) => setChannel(e.target.value as "sms" | "email" | "whatsapp")}
          >
            <option value="whatsapp">WhatsApp</option>
            <option value="sms">SMS</option>
            <option value="email">Email</option>
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="aud_match">Match</Label>
          <select
            id="aud_match"
            className="flex h-10 w-full rounded-md border border-[var(--border)] bg-card px-3 text-sm"
            value={match}
            onChange={(e) => setMatch(e.target.value as "and" | "or")}
          >
            <option value="and">All rules (AND)</option>
            <option value="or">Any rule (OR)</option>
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="aud_field">Filter</Label>
          <select
            id="aud_field"
            className="flex h-10 w-full rounded-md border border-[var(--border)] bg-card px-3 text-sm"
            value={field}
            onChange={(e) => {
              setField(e.target.value);
              setValue("");
              setOp("eq");
            }}
          >
            {FIELD_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="aud_value">Value</Label>
          {consentField ? (
            <select
              id="aud_value"
              className="flex h-10 w-full rounded-md border border-[var(--border)] bg-card px-3 text-sm"
              value={value || "true"}
              onChange={(e) => setValue(e.target.value)}
            >
              <option value="true">Granted</option>
              <option value="false">Not granted</option>
            </select>
          ) : (
            <Input
              id="aud_value"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder={field.includes("budget") ? "2500000" : "new"}
            />
          )}
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button type="button" onClick={() => void runPreview()} disabled={pending}>
          {pending ? "Working…" : "Preview audience"}
        </Button>
        <Input
          className="max-w-xs"
          placeholder="Save as segment name"
          value={segmentName}
          onChange={(e) => setSegmentName(e.target.value)}
        />
        <Button type="button" variant="outline" onClick={() => void saveSegment()} disabled={pending}>
          Save segment
        </Button>
      </div>

      {error && <p className="text-sm text-destructive">{error}</p>}

      {preview && (
        <div className="space-y-3 rounded-md border border-[var(--border)] p-4">
          <div className="flex flex-wrap gap-2">
            <Badge>Matched {preview.matched}</Badge>
            <Badge>Eligible {preview.eligible}</Badge>
            <Badge>Excluded {preview.excluded}</Badge>
          </div>
          {preview.sample.length > 0 && (
            <p className="text-sm text-[var(--muted-foreground)]">
              Sample: {preview.sample.map((row) => row.name).join(", ")}
            </p>
          )}
          <ul className="list-disc space-y-1 pl-5 text-xs text-[var(--muted-foreground)]">
            {preview.notes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="space-y-2">
        <Label>Saved segments</Label>
        {segments.length === 0 ? (
          <p className="text-sm text-[var(--muted-foreground)]">No saved segments yet.</p>
        ) : (
          <ul className="space-y-2">
            {segments.map((segment) => (
              <li
                key={segment.id}
                className="rounded-md border border-[var(--border)] px-3 py-2 text-sm"
              >
                <p className="font-medium">{segment.name}</p>
                <p className="text-xs text-[var(--muted-foreground)]">
                  {new Date(segment.created_at).toLocaleString("en-IN")}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
