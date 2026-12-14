"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { AlertTriangle, Loader2, Pencil } from "lucide-react";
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
import { LEAD_SOURCES } from "@/lib/crm/lead-statuses";
import { cleanMobile, validateLeadInput } from "@/lib/leads/lead-input";
import { sourceLabel } from "@/lib/ui-format";
import { cn } from "@/lib/utils";
import { Field, selectClass } from "./field";
import { PropertyPicker, type PickedProperty } from "./property-picker";
import { QuotationPicker, type PickedQuotation } from "./quotation-picker";
import { DuplicateList, type DuplicateItem } from "./duplicate-list";

export type EditableLeadProps = {
  id: string;
  name: string;
  mobile: string;
  whatsapp_number: string | null;
  email: string | null;
  interested_type: string | null;
  preferred_location: string | null;
  budget_min: number | string | null;
  budget_max: number | string | null;
  intent: string | null;
  source: string;
  external_lead_id: string | null;
  message: string | null;
  consent: boolean;
  listing_id: string | null;
  listing_title: string | null;
  property_code: string | null;
  quotation_id?: string | null;
  quotation_number?: string | null;
  quotation_status?: string | null;
  quotation_total?: number | string | null;
  quotation_recipient_name?: string | null;
  quotation_listing_title?: string | null;
};

/** 8000000 → "80 lakh", 12000000 → "1.2 cr": the way dealers write budgets. */
export function budgetText(value: number | string | null) {
  if (value == null || value === "") return "";
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return n === 0 ? "0" : "";
  const fmt = (x: number) => String(Number(x.toFixed(2)));
  if (n >= 10_000_000 && Math.abs(Number((n / 10_000_000).toFixed(2)) * 10_000_000 - n) < 1) {
    return `${fmt(n / 10_000_000)} cr`;
  }
  if (n >= 100_000 && Math.abs(Number((n / 100_000).toFixed(2)) * 100_000 - n) < 1) {
    return `${fmt(n / 100_000)} lakh`;
  }
  return String(Math.round(n));
}

function initialValues(lead: EditableLeadProps) {
  const wa = lead.whatsapp_number || "";
  return {
    name: lead.name || "",
    mobile: lead.mobile || "",
    // Same as mobile → leave empty, so changing the mobile moves WhatsApp with it.
    whatsapp_number: wa && cleanMobile(wa) !== cleanMobile(lead.mobile) ? wa : "",
    email: lead.email || "",
    interested_type: lead.interested_type || "",
    preferred_location: lead.preferred_location || "",
    budget_min: budgetText(lead.budget_min),
    budget_max: budgetText(lead.budget_max),
    intent: lead.intent || "",
    source: lead.source || "manual",
    external_lead_id: lead.external_lead_id || "",
    message: lead.message || "",
  };
}

type Values = ReturnType<typeof initialValues>;

export function EditLeadButton({ lead }: { lead: EditableLeadProps }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        <Pencil /> Edit details
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        {open ? <EditLeadForm lead={lead} onDone={() => setOpen(false)} /> : null}
      </Dialog>
    </>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="space-y-3">
      <legend className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{title}</legend>
      <div className="grid gap-4 sm:grid-cols-2">{children}</div>
    </fieldset>
  );
}

function EditLeadForm({ lead, onDone }: { lead: EditableLeadProps; onDone: () => void }) {
  const router = useRouter();
  const start = useRef(initialValues(lead));
  const [v, setV] = useState<Values>({ ...start.current });
  const [consent, setConsent] = useState(Boolean(lead.consent));
  const [property, setProperty] = useState<PickedProperty | null>(
    lead.listing_id
      ? {
          id: lead.listing_id,
          title: lead.listing_title || "Linked property",
          property_code: lead.property_code,
          locality: null,
        }
      : null,
  );
  const [quotation, setQuotation] = useState<PickedQuotation | null>(
    lead.quotation_id
      ? {
          id: lead.quotation_id,
          quotation_number: lead.quotation_number || "Quotation",
          status: lead.quotation_status || "draft",
          total: lead.quotation_total != null ? Number(lead.quotation_total) : null,
          recipient_name: lead.quotation_recipient_name || null,
          listing_title: lead.quotation_listing_title || null,
        }
      : null,
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [matches, setMatches] = useState<DuplicateItem[]>([]);
  const [blocked, setBlocked] = useState(false);
  const firstErrorRef = useRef<string | null>(null);

  const set = (k: keyof Values) => (e: { target: { value: string } }) => {
    setV((s) => ({ ...s, [k]: e.target.value }));
    if (errors[k]) setErrors((x) => ({ ...x, [k]: "" }));
    if (k === "mobile" || k === "email" || k === "external_lead_id") setBlocked(false);
  };

  const sourceOptions = (LEAD_SOURCES as readonly string[]).includes(lead.source)
    ? LEAD_SOURCES
    : [lead.source, ...LEAD_SOURCES];

  const dirty =
    (Object.keys(v) as (keyof Values)[]).some((k) => v[k] !== start.current[k]) ||
    consent !== Boolean(lead.consent) ||
    (property?.id ?? null) !== (lead.listing_id ?? null) ||
    (quotation?.id ?? null) !== (lead.quotation_id ?? null);

  // Live duplicate hint, only for the contact details that were changed.
  useEffect(() => {
    const s = start.current;
    const digits = v.mobile.replace(/\D/g, "");
    const qs = new URLSearchParams();
    if (digits.length >= 10 && digits !== s.mobile.replace(/\D/g, "")) qs.set("mobile", digits);
    if (/\S+@\S+\.\S+/.test(v.email) && v.email.trim().toLowerCase() !== s.email.trim().toLowerCase()) {
      qs.set("email", v.email.trim());
    }
    if (v.external_lead_id.trim() && v.external_lead_id.trim() !== s.external_lead_id.trim()) {
      qs.set("external_lead_id", v.external_lead_id.trim());
    }
    if (![...qs.keys()].length) {
      setMatches([]);
      return;
    }
    qs.set("exclude_id", lead.id);
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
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
  }, [v.mobile, v.email, v.external_lead_id, lead.id]);

  useEffect(() => {
    if (firstErrorRef.current) {
      document.getElementById(`lead-${firstErrorRef.current}`)?.focus();
      firstErrorRef.current = null;
    }
  }, [errors]);

  async function submit(e: FormEvent, allowDuplicate = false) {
    e.preventDefault();
    setFormError(null);
    if (!dirty) {
      onDone();
      return;
    }
    const payload = {
      ...v,
      consent,
      listing_id: property?.id ?? null,
      quotation_id: quotation?.id ?? null,
      allow_duplicate: allowDuplicate,
    };
    const check = validateLeadInput(payload, { defaultSource: lead.source });
    if (!check.ok) {
      const errs = { ...(check.errors as Record<string, string>) };
      delete errs.status;
      if (Object.keys(errs).length > 0) {
        firstErrorRef.current = Object.keys(errs)[0] ?? null;
        setErrors(errs);
        return;
      }
    }
    setPending(true);
    try {
      const res = await fetch(`/api/leads/${lead.id}/details`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as {
        errors?: Record<string, string>;
        duplicates?: DuplicateItem[];
        changed?: string[];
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
      if (res.status === 409 && data.error === "merged") {
        setFormError("This lead was merged into another lead, so it can't be edited.");
        return;
      }
      if (!res.ok) {
        setFormError("Couldn't save the changes. Please try again.");
        return;
      }
      onDone();
      router.replace(`/portal/leads/${lead.id}${data.changed?.length ? "?edited=1" : ""}`, { scroll: false });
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
        <DialogTitle>Edit lead details</DialogTitle>
        <DialogDescription>
          Fix a wrong name or number, or update what the customer wants. Every change is saved to the activity
          timeline. To change the stage or agent, use the Update box.
        </DialogDescription>
      </DialogHeader>
      <form onSubmit={(e) => submit(e)} noValidate className="flex min-h-0 flex-1 flex-col">
        <DialogBody className="space-y-6">
          <Section title="Contact">
            <Field id="lead-name" label="Name" required error={err("name")}>
              <Input id="lead-name" value={v.name} onChange={set("name")} autoComplete="off" autoFocus {...aria("name")} />
            </Field>
            <Field id="lead-mobile" label="Mobile" required error={err("mobile")} help="10-digit number, with or without +91">
              <Input id="lead-mobile" inputMode="tel" value={v.mobile} onChange={set("mobile")} autoComplete="off" {...aria("mobile")} />
            </Field>
            <Field id="lead-whatsapp_number" label="WhatsApp number" error={err("whatsapp_number")} help="Leave empty if same as mobile">
              <Input id="lead-whatsapp_number" inputMode="tel" value={v.whatsapp_number} onChange={set("whatsapp_number")} {...aria("whatsapp_number")} />
            </Field>
            <Field id="lead-email" label="Email" error={err("email")}>
              <Input id="lead-email" type="email" value={v.email} onChange={set("email")} {...aria("email")} />
            </Field>
          </Section>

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
                {blocked ? "Another lead already has this number, email or portal ID" : "Possible match already in your leads"}
              </p>
              <DuplicateList items={matches} className="mt-2" />
              {blocked ? (
                <p className="mt-2 text-xs text-muted-foreground">
                  Open the other lead, or choose <b>Save anyway</b>. You can merge them later.
                </p>
              ) : null}
            </div>
          ) : null}

          <Section title="What they want">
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
            <Field id="lead-intent" label="Looking to" error={err("intent")}>
              <select id="lead-intent" className={selectClass} value={v.intent} onChange={set("intent")}>
                <option value="">Not sure</option>
                <option value="buy">Buy</option>
                <option value="rent">Rent</option>
                <option value="lease">Lease</option>
                <option value="sell">Sell</option>
              </select>
            </Field>
            <Field id="lead-interested_type" label="Property type">
              <Input id="lead-interested_type" placeholder="e.g. 3 BHK flat" value={v.interested_type} onChange={set("interested_type")} />
            </Field>
            <Field id="lead-preferred_location" label="Location" className="sm:col-span-2">
              <Input id="lead-preferred_location" placeholder="e.g. Sector 54" value={v.preferred_location} onChange={set("preferred_location")} />
            </Field>
            <Field id="lead-budget_min" label="Budget from" error={err("budget_min")} help="e.g. 80 lakh">
              <Input id="lead-budget_min" value={v.budget_min} onChange={set("budget_min")} {...aria("budget_min")} />
            </Field>
            <Field id="lead-budget_max" label="Budget up to" error={err("budget_max")} help="e.g. 1.2 cr">
              <Input id="lead-budget_max" value={v.budget_max} onChange={set("budget_max")} {...aria("budget_max")} />
            </Field>
          </Section>

          <Section title="Where it came from">
            <Field id="lead-source" label="Source">
              <select id="lead-source" className={selectClass} value={v.source} onChange={set("source")}>
                {sourceOptions.map((s) => (
                  <option key={s} value={s}>
                    {sourceLabel(s)}
                  </option>
                ))}
              </select>
            </Field>
            <Field id="lead-external_lead_id" label="Portal lead ID" help="From 99acres, Housing, MagicBricks…">
              <Input id="lead-external_lead_id" value={v.external_lead_id} onChange={set("external_lead_id")} />
            </Field>
            <Field id="lead-message" label="Customer message / notes" className="sm:col-span-2">
              <textarea
                id="lead-message"
                rows={3}
                value={v.message}
                onChange={set("message")}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </Field>
          </Section>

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
              Save anyway
            </Button>
          ) : null}
          {blocked && matches[0] ? (
            <Button asChild>
              <Link href={`/portal/leads/${matches[0].id}`}>Open other lead</Link>
            </Button>
          ) : (
            <Button type="submit" disabled={pending || !dirty}>
              {pending ? <Loader2 className="animate-spin" /> : null}
              {pending ? "Saving…" : "Save changes"}
            </Button>
          )}
        </DialogFooter>
      </form>
    </DialogContent>
  );
}
