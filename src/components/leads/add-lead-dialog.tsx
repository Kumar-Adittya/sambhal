"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { AlertTriangle, ChevronDown, Loader2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { LEAD_SOURCES, LEAD_STATUS_LABELS, V1_LEAD_STATUSES } from "@/lib/crm/lead-statuses";
import { validateLeadInput } from "@/lib/leads/lead-input";
import { sourceLabel } from "@/lib/ui-format";
import { cn } from "@/lib/utils";
import { Field, selectClass } from "./field";
import { PropertyPicker, type PickedProperty } from "./property-picker";
import { QuotationPicker, type PickedQuotation } from "./quotation-picker";
import { DuplicateList, type DuplicateItem } from "./duplicate-list";

type Agent = { id: string; name: string };

const EMPTY = {
  name: "",
  mobile: "",
  email: "",
  whatsapp_number: "",
  intent: "",
  interested_type: "",
  preferred_location: "",
  budget_min: "",
  budget_max: "",
  status: "new",
  source: "manual",
  assigned_to_user_id: "",
  external_lead_id: "",
  message: "",
};

export function AddLeadButton({ agents }: { agents: Agent[] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <Plus /> Add lead
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        {open ? <AddLeadForm agents={agents} onDone={() => setOpen(false)} /> : null}
      </Dialog>
    </>
  );
}

function AddLeadForm({ agents, onDone }: { agents: Agent[]; onDone: () => void }) {
  const router = useRouter();
  const [v, setV] = useState({ ...EMPTY });
  const [consent, setConsent] = useState(false);
  const [property, setProperty] = useState<PickedProperty | null>(null);
  const [quotation, setQuotation] = useState<PickedQuotation | null>(null);
  const [more, setMore] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [matches, setMatches] = useState<DuplicateItem[]>([]);
  const [blocked, setBlocked] = useState(false); // server said "possible duplicate"
  const firstErrorRef = useRef<string | null>(null);

  const set = (k: keyof typeof EMPTY) => (e: { target: { value: string } }) => {
    setV((s) => ({ ...s, [k]: e.target.value }));
    if (errors[k]) setErrors((x) => ({ ...x, [k]: "" }));
    if (k === "mobile" || k === "email" || k === "external_lead_id") setBlocked(false);
  };

  // Live duplicate hint while typing phone / email / portal id.
  useEffect(() => {
    const digits = v.mobile.replace(/\D/g, "");
    const hasKey = digits.length >= 10 || /\S+@\S+\.\S+/.test(v.email) || v.external_lead_id.trim();
    if (!hasKey) {
      setMatches([]);
      return;
    }
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      const qs = new URLSearchParams();
      if (digits.length >= 10) qs.set("mobile", digits);
      if (/\S+@\S+\.\S+/.test(v.email)) qs.set("email", v.email.trim());
      if (v.external_lead_id.trim()) qs.set("external_lead_id", v.external_lead_id.trim());
      try {
        const res = await fetch(`/api/leads/duplicates?${qs}`, { signal: ctrl.signal });
        if (res.ok) setMatches(((await res.json()) as { duplicates: DuplicateItem[] }).duplicates);
      } catch {
        /* hint only */
      }
    }, 350);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [v.mobile, v.email, v.external_lead_id]);

  useEffect(() => {
    if (firstErrorRef.current) {
      document.getElementById(`lead-${firstErrorRef.current}`)?.focus();
      firstErrorRef.current = null;
    }
  }, [errors]);

  async function submit(e: FormEvent, allowDuplicate = false) {
    e.preventDefault();
    setFormError(null);
    const payload = {
      ...v,
      consent,
      listing_id: property?.id ?? null,
      quotation_id: quotation?.id ?? null,
      assigned_to_user_id: v.assigned_to_user_id || null,
      allow_duplicate: allowDuplicate,
    };
    const check = validateLeadInput(payload, { defaultSource: "manual" });
    if (!check.ok) {
      const errs = check.errors as Record<string, string>;
      const optionalKeys = ["email", "whatsapp_number", "budget_min", "budget_max", "intent", "external_lead_id"];
      if (optionalKeys.some((k) => errs[k])) setMore(true);
      firstErrorRef.current = Object.keys(errs)[0] ?? null;
      setErrors(errs);
      return;
    }
    setPending(true);
    try {
      const res = await fetch("/api/leads/manual", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as {
        errors?: Record<string, string>;
        duplicates?: DuplicateItem[];
        lead?: { id: string };
        error?: string;
      };
      if (res.status === 400 && data.errors) {
        firstErrorRef.current = Object.keys(data.errors)[0] ?? null;
        setErrors(data.errors);
        return;
      }
      if (res.status === 409 && data.duplicates) {
        setMatches(data.duplicates);
        setBlocked(true);
        return;
      }
      if (!res.ok || !data.lead) {
        setFormError(data.error ? `Couldn't save: ${data.error}` : "Couldn't save the lead. Please try again.");
        return;
      }
      onDone();
      router.push(`/portal/leads/${data.lead.id}?added=1`);
      router.refresh();
    } catch {
      setFormError("No connection. Check your internet and try again.");
    } finally {
      setPending(false);
    }
  }

  const err = (k: string) => errors[k] || undefined;
  const aria = (k: string) =>
    errors[k] ? { "aria-invalid": true as const, "aria-describedby": `lead-${k}-error` } : {};

  return (
    <DialogContent wide className="max-w-2xl">
      <DialogHeader>
        <DialogTitle>Add lead</DialogTitle>
        <DialogDescription>
          Fields marked <span className="text-destructive">*</span> are required.
        </DialogDescription>
      </DialogHeader>
      <form onSubmit={(e) => submit(e)} noValidate className="flex min-h-0 flex-1 flex-col">
        <DialogBody className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="lead-name" label="Name" required error={err("name")}>
              <Input id="lead-name" value={v.name} onChange={set("name")} autoComplete="off" autoFocus {...aria("name")} />
            </Field>
            <Field id="lead-mobile" label="Mobile" required error={err("mobile")} help="10-digit number, with or without +91">
              <Input id="lead-mobile" inputMode="tel" value={v.mobile} onChange={set("mobile")} autoComplete="off" {...aria("mobile")} />
            </Field>
          </div>

          {matches.length > 0 ? (
            <div
              className={cn(
                "rounded-lg border p-3 text-sm",
                blocked ? "border-warning bg-warning-soft" : "border-border bg-muted",
              )}
              role="status"
            >
              <p className="flex items-center gap-2 font-medium">
                <AlertTriangle className="h-4 w-4 text-warning" aria-hidden />
                {blocked ? "This person may already be in your leads" : "Possible match already in your leads"}
              </p>
              <DuplicateList items={matches} className="mt-2" />
              {blocked ? (
                <p className="mt-2 text-xs text-muted-foreground">
                  Open the existing lead to update it, or choose <b>Add anyway</b> below. You can merge them later.
                </p>
              ) : null}
            </div>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="lead-property" label="Property" error={err("listing_id")} className="sm:col-span-2">
              <PropertyPicker id="lead-property" value={property} onChange={setProperty} invalid={!!errors.listing_id} />
            </Field>
            <Field id="lead-quotation" label="Quotation" error={err("quotation_id")} className="sm:col-span-2">
              <QuotationPicker
                id="lead-quotation"
                value={quotation}
                onChange={setQuotation}
                invalid={!!errors.quotation_id}
              />
            </Field>
            <Field id="lead-status" label="Stage" error={err("status")}>
              <select id="lead-status" className={selectClass} value={v.status} onChange={set("status")}>
                {V1_LEAD_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {LEAD_STATUS_LABELS[s]}
                  </option>
                ))}
              </select>
            </Field>
            <Field id="lead-assigned_to_user_id" label="Agent" error={err("assigned_to_user_id")}>
              <select
                id="lead-assigned_to_user_id"
                className={selectClass}
                value={v.assigned_to_user_id}
                onChange={set("assigned_to_user_id")}
              >
                <option value="">Not assigned</option>
                {agents.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field id="lead-interested_type" label="Property type">
              <Input id="lead-interested_type" placeholder="e.g. 3 BHK flat" value={v.interested_type} onChange={set("interested_type")} />
            </Field>
            <Field id="lead-preferred_location" label="Location">
              <Input id="lead-preferred_location" placeholder="e.g. Sector 54" value={v.preferred_location} onChange={set("preferred_location")} />
            </Field>
          </div>

          <button
            type="button"
            onClick={() => setMore((m) => !m)}
            className="flex items-center gap-1 text-sm font-medium text-primary"
            aria-expanded={more}
          >
            <ChevronDown className={cn("h-4 w-4 transition-transform", more && "rotate-180")} />
            {more ? "Fewer details" : "More details (budget, email, source…)"}
          </button>

          {more ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field id="lead-budget_min" label="Budget from" error={err("budget_min")} help="e.g. 80 lakh">
                <Input id="lead-budget_min" value={v.budget_min} onChange={set("budget_min")} {...aria("budget_min")} />
              </Field>
              <Field id="lead-budget_max" label="Budget up to" error={err("budget_max")} help="e.g. 1.2 cr">
                <Input id="lead-budget_max" value={v.budget_max} onChange={set("budget_max")} {...aria("budget_max")} />
              </Field>
              <Field id="lead-intent" label="Looking to" error={err("intent")}>
                <select id="lead-intent" className={selectClass} value={v.intent} onChange={set("intent")}>
                  <option value="">Not sure</option>
                  <option value="buy">Buy</option>
                  <option value="rent">Rent</option>
                  <option value="lease">Lease</option>
                  <option value="sell">Sell</option>
                </select>
              </Field>
              <Field id="lead-source" label="Source">
                <select id="lead-source" className={selectClass} value={v.source} onChange={set("source")}>
                  {LEAD_SOURCES.map((s) => (
                    <option key={s} value={s}>
                      {sourceLabel(s)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field id="lead-email" label="Email" error={err("email")}>
                <Input id="lead-email" type="email" value={v.email} onChange={set("email")} {...aria("email")} />
              </Field>
              <Field id="lead-whatsapp_number" label="WhatsApp number" error={err("whatsapp_number")} help="Leave empty if same as mobile">
                <Input id="lead-whatsapp_number" inputMode="tel" value={v.whatsapp_number} onChange={set("whatsapp_number")} {...aria("whatsapp_number")} />
              </Field>
              <Field id="lead-external_lead_id" label="Portal lead ID" help="From 99acres, Housing, MagicBricks…">
                <Input id="lead-external_lead_id" value={v.external_lead_id} onChange={set("external_lead_id")} />
              </Field>
              <Field id="lead-message" label="Notes" className="sm:col-span-2">
                <textarea
                  id="lead-message"
                  rows={3}
                  value={v.message}
                  onChange={set("message")}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </Field>
            </div>
          ) : null}

          <div className="space-y-1">
            <label className="flex items-start gap-2 text-sm">
              <input
                id="lead-consent"
                type="checkbox"
                checked={consent}
                onChange={(e) => {
                  setConsent(e.target.checked);
                  if (errors.consent) setErrors((x) => ({ ...x, consent: "" }));
                }}
                className="mt-0.5 h-4 w-4 rounded border-input accent-[var(--primary)]"
                {...aria("consent")}
              />
              <span>
                The customer agreed to be contacted about properties
                <span className="ml-0.5 text-destructive" aria-hidden>
                  *
                </span>
              </span>
            </label>
            {errors.consent ? (
              <p id="lead-consent-error" className="text-xs text-destructive" role="alert">
                {errors.consent}
              </p>
            ) : null}
          </div>

          {formError ? (
            <p className="rounded-md bg-destructive-soft px-3 py-2 text-sm text-destructive" role="alert">
              {formError}
            </p>
          ) : null}
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={onDone}>
            Cancel
          </Button>
          {blocked ? (
            <Button type="button" variant="outline" disabled={pending} onClick={(e) => submit(e, true)}>
              Add anyway
            </Button>
          ) : null}
          {blocked && matches[0] ? (
            <Button asChild>
              <Link href={`/portal/leads/${matches[0].id}`}>Open existing lead</Link>
            </Button>
          ) : (
            <Button type="submit" disabled={pending}>
              {pending ? <Loader2 className="animate-spin" /> : null}
              {pending ? "Saving…" : "Save lead"}
            </Button>
          )}
        </DialogFooter>
      </form>
    </DialogContent>
  );
}
