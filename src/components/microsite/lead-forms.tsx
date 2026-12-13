"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type FormState = "idle" | "submitting" | "success" | "error";

async function submitLead(body: Record<string, unknown>) {
  const res = await fetch("/api/leads", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) throw new Error(data.error || "Something went wrong");
  return data;
}

/** datetime-local has no zone; send the instant in the visitor's own time zone. */
function localTimeToIso(value: FormDataEntryValue | null) {
  if (!value) return null;
  const d = new Date(String(value));
  return Number.isNaN(d.getTime()) ? String(value) : d.toISOString();
}

function ConsentField({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex items-start gap-2 text-sm text-[var(--muted-foreground)]">
      <input
        type="checkbox"
        className="mt-1 h-4 w-4 accent-[var(--ms-primary)]"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        required
      />
      <span>I consent to being contacted about this enquiry on phone/WhatsApp/email.</span>
    </label>
  );
}

function FormStatus({ state, error }: { state: FormState; error: string | null }) {
  if (state === "success") {
    return (
      <p className="rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
        Thanks — we&apos;ve received your request and will get back shortly.
      </p>
    );
  }
  if (state === "error") {
    return (
      <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
        {error || "Could not submit. Please try again."}
      </p>
    );
  }
  return null;
}

export function EnquiryForm({
  accountId,
  slug,
  listingId,
  source = "website",
  intentDefault = "buy",
  submitLabel = "Send enquiry",
  onDone,
}: {
  accountId: string;
  slug?: string;
  listingId?: string | null;
  source?: string;
  intentDefault?: string;
  submitLabel?: string;
  onDone?: () => void;
}) {
  const [state, setState] = useState<FormState>("idle");
  const [error, setError] = useState<string | null>(null);
  const [consent, setConsent] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    // Keep the form: React clears e.currentTarget once the handler awaits.
    const form = e.currentTarget;
    const fd = new FormData(form);
    if (fd.get("website")) return; // honeypot
    setState("submitting");
    setError(null);
    try {
      await submitLead({
        account_id: accountId,
        slug,
        listing_id: listingId || null,
        name: fd.get("name"),
        mobile: fd.get("mobile"),
        email: fd.get("email") || null,
        preferred_location: fd.get("preferred_location") || null,
        budget_max: fd.get("budget_max") ? Number(fd.get("budget_max")) : null,
        intent: fd.get("intent") || intentDefault,
        message: fd.get("message") || null,
        source,
        consent,
      });
      setState("success");
      form.reset();
      setConsent(false);
      // Let the visitor see the confirmation before the dialog closes.
      if (onDone) setTimeout(onDone, 1800);
    } catch (err) {
      setState("error");
      setError(err instanceof Error ? err.message : "Failed");
    }
  }

  return (
    <form className="space-y-3" onSubmit={onSubmit}>
      <input type="text" name="website" className="hidden" tabIndex={-1} autoComplete="off" />
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="enq-name">Name</Label>
          <Input id="enq-name" name="name" required placeholder="Your name" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="enq-mobile">Mobile</Label>
          <Input id="enq-mobile" name="mobile" required placeholder="91XXXXXXXXXX" />
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="enq-email">Email</Label>
          <Input id="enq-email" name="email" type="email" placeholder="optional" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="enq-intent">Intent</Label>
          <select
            id="enq-intent"
            name="intent"
            defaultValue={intentDefault}
            className="flex h-10 w-full rounded-md border border-[var(--border)] bg-white px-3 text-sm"
          >
            <option value="buy">Buy</option>
            <option value="rent">Rent</option>
            <option value="lease">Lease</option>
          </select>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="enq-loc">Preferred locality</Label>
          <Input id="enq-loc" name="preferred_location" placeholder="e.g. Bandra" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="enq-budget">Budget (₹)</Label>
          <Input id="enq-budget" name="budget_max" type="number" min={0} placeholder="Max budget" />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="enq-msg">Message</Label>
        <textarea
          id="enq-msg"
          name="message"
          rows={3}
          className="w-full rounded-md border border-[var(--border)] bg-white px-3 py-2 text-sm text-[var(--ms-ink)] placeholder:text-[var(--muted-foreground)]"
          placeholder="Tell us what you're looking for"
        />
      </div>
      <ConsentField checked={consent} onChange={setConsent} />
      <FormStatus state={state} error={error} />
      <Button type="submit" disabled={!consent || state === "submitting"} className="w-full">
        {state === "submitting" ? "Sending…" : submitLabel}
      </Button>
    </form>
  );
}

export function CallbackForm({
  accountId,
  slug,
  listingId,
  onDone,
}: {
  accountId: string;
  slug?: string;
  listingId?: string | null;
  onDone?: () => void;
}) {
  const [state, setState] = useState<FormState>("idle");
  const [error, setError] = useState<string | null>(null);
  const [consent, setConsent] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    // Keep the form: React clears e.currentTarget once the handler awaits.
    const form = e.currentTarget;
    const fd = new FormData(form);
    if (fd.get("website")) return;
    setState("submitting");
    setError(null);
    try {
      await submitLead({
        account_id: accountId,
        slug,
        listing_id: listingId || null,
        name: fd.get("name"),
        mobile: fd.get("mobile"),
        message: fd.get("query") || "Callback requested",
        preferred_at: localTimeToIso(fd.get("preferred_at")),
        source: "callback",
        intent: "buy",
        consent,
        flags: { callback: true },
      });
      setState("success");
      form.reset();
      setConsent(false);
      // Let the visitor see the confirmation before the dialog closes.
      if (onDone) setTimeout(onDone, 1800);
    } catch (err) {
      setState("error");
      setError(err instanceof Error ? err.message : "Failed");
    }
  }

  return (
    <form className="space-y-3" onSubmit={onSubmit}>
      <input type="text" name="website" className="hidden" tabIndex={-1} autoComplete="off" />
      <div className="space-y-1.5">
        <Label htmlFor="cb-name">Name</Label>
        <Input id="cb-name" name="name" required />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="cb-mobile">Phone</Label>
        <Input id="cb-mobile" name="mobile" required placeholder="91XXXXXXXXXX" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="cb-time">Preferred time</Label>
        <Input id="cb-time" name="preferred_at" type="datetime-local" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="cb-query">What should we discuss?</Label>
        <textarea
          id="cb-query"
          name="query"
          rows={3}
          className="w-full rounded-md border border-[var(--border)] bg-white px-3 py-2 text-sm text-[var(--ms-ink)] placeholder:text-[var(--muted-foreground)]"
        />
      </div>
      <ConsentField checked={consent} onChange={setConsent} />
      <FormStatus state={state} error={error} />
      <Button type="submit" disabled={!consent || state === "submitting"} className="w-full">
        {state === "submitting" ? "Submitting…" : "Request callback"}
      </Button>
    </form>
  );
}

export function SiteVisitForm({
  accountId,
  slug,
  listingId,
  onDone,
}: {
  accountId: string;
  slug?: string;
  listingId?: string | null;
  onDone?: () => void;
}) {
  const [state, setState] = useState<FormState>("idle");
  const [error, setError] = useState<string | null>(null);
  const [consent, setConsent] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    // Keep the form: React clears e.currentTarget once the handler awaits.
    const form = e.currentTarget;
    const fd = new FormData(form);
    if (fd.get("website")) return;
    setState("submitting");
    setError(null);
    try {
      await submitLead({
        account_id: accountId,
        slug,
        listing_id: listingId || null,
        name: fd.get("name"),
        mobile: fd.get("mobile"),
        message: fd.get("notes") || "Site visit requested",
        preferred_at: localTimeToIso(fd.get("preferred_at")),
        visitors_count: fd.get("visitors_count") ? Number(fd.get("visitors_count")) : 1,
        source: "site_visit",
        intent: "buy",
        consent,
        flags: { siteVisit: true },
      });
      setState("success");
      form.reset();
      setConsent(false);
      // Let the visitor see the confirmation before the dialog closes.
      if (onDone) setTimeout(onDone, 1800);
    } catch (err) {
      setState("error");
      setError(err instanceof Error ? err.message : "Failed");
    }
  }

  return (
    <form className="space-y-3" onSubmit={onSubmit}>
      <input type="text" name="website" className="hidden" tabIndex={-1} autoComplete="off" />
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="sv-name">Name</Label>
          <Input id="sv-name" name="name" required />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="sv-mobile">Mobile</Label>
          <Input id="sv-mobile" name="mobile" required />
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="sv-time">Preferred slot</Label>
          <Input id="sv-time" name="preferred_at" type="datetime-local" required />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="sv-visitors">Visitors</Label>
          <Input id="sv-visitors" name="visitors_count" type="number" min={1} defaultValue={1} />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="sv-notes">Notes</Label>
        <textarea
          id="sv-notes"
          name="notes"
          rows={2}
          className="w-full rounded-md border border-[var(--border)] bg-white px-3 py-2 text-sm text-[var(--ms-ink)] placeholder:text-[var(--muted-foreground)]"
          placeholder="Any preferences for the visit?"
        />
      </div>
      <ConsentField checked={consent} onChange={setConsent} />
      <FormStatus state={state} error={error} />
      <Button type="submit" disabled={!consent || state === "submitting"} className="w-full">
        {state === "submitting" ? "Booking…" : "Schedule visit"}
      </Button>
    </form>
  );
}
