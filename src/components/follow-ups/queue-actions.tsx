"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useState, useTransition } from "react";
import { CalendarClock, CheckCircle2, ClipboardCheck, MessageCircle, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

/** What the queue item hands to its actions (serialisable from the server page). */
export type ActionTarget = {
  name: string;
  leadId: string | null;
  status: string | null;
  phone: string | null;
  whatsappHref: string | null;
  /** True for fictional demo numbers: WhatsApp stays off. */
  demoPhone: boolean;
  /** Open callback requests this call would settle. */
  callbackIds: string[];
  /** Site visit attached to the item, if any. */
  visit: { id: string; when: string; needsResult: boolean; listingId: string | null } | null;
  /** The lead's linked property, used when a visit is booked from here. */
  listingId: string | null;
  /** Primary action shown as the filled button. */
  primary: "call" | "confirm_visit" | "visit_result";
};

const DONE_EVENT = "followups:done";

function announce(message: string) {
  window.dispatchEvent(new CustomEvent(DONE_EVENT, { detail: message }));
}

/** Page-level success message after an action (screen readers hear it too). */
export function QueueToast() {
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | undefined;
    const on = (e: Event) => {
      setMsg((e as CustomEvent<string>).detail);
      clearTimeout(t);
      t = setTimeout(() => setMsg(null), 5000);
    };
    window.addEventListener(DONE_EVENT, on);
    return () => {
      window.removeEventListener(DONE_EVENT, on);
      clearTimeout(t);
    };
  }, []);
  return (
    <div aria-live="polite" role="status" className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex justify-center px-4">
      {msg ? (
        <p className="pointer-events-auto flex items-center gap-2 rounded-lg border border-border bg-card px-4 py-2.5 text-sm text-foreground shadow-lg">
          <CheckCircle2 className="h-4 w-4 text-success" aria-hidden /> {msg}
        </p>
      ) : null}
    </div>
  );
}

const pad = (n: number) => String(n).padStart(2, "0");
function toLocalInput(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
/** `hour`:00 India time, `daysAhead` days from today in India (quick picks match the IST times shown). */
function at(daysAhead: number, hour: number) {
  const [y, m, d] = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" })
    .format(new Date())
    .split("-")
    .map(Number);
  // IST is UTC+5:30 all year (no daylight saving).
  return new Date(Date.UTC(y, m - 1, d + daysAhead, hour, 0) - 330 * 60_000);
}

type NextStep = "2h" | "tomorrow" | "3days" | "pick" | "none";
const NEXT_STEPS: { value: NextStep; label: string }[] = [
  { value: "2h", label: "In 2 hours" },
  { value: "tomorrow", label: "Tomorrow 11 AM" },
  { value: "3days", label: "In 3 days" },
  { value: "pick", label: "Pick a time" },
  { value: "none", label: "No follow-up" },
];

function nextStepDate(step: NextStep, picked: string): Date | null {
  if (step === "2h") return new Date(Date.now() + 2 * 3_600_000);
  if (step === "tomorrow") return at(1, 11);
  if (step === "3days") return at(3, 11);
  if (step === "pick") return picked ? new Date(picked) : null;
  return null;
}

type Outcome = "interested" | "thinking" | "no_answer" | "visit" | "not_interested";
const OUTCOMES: { value: Outcome; label: string; hint: string }[] = [
  { value: "interested", label: "Spoke, interested", hint: "Status becomes Interested" },
  { value: "thinking", label: "Spoke, will decide later", hint: "Status becomes Contacted if still New" },
  { value: "no_answer", label: "No answer / busy", hint: "Pick when to try again" },
  { value: "visit", label: "Site visit booked", hint: "Adds the visit to Site visits" },
  { value: "not_interested", label: "Not interested", hint: "Moves the lead to Lost" },
];

/** Statuses that are already past "interested" and shouldn't be pulled back. */
const ADVANCED = new Set(["site_visit_scheduled", "site_visit_completed", "negotiation", "quotation_sent", "qualified"]);

const ERRORS: Record<string, string> = {
  visit_time_required: "Pick a visit date and time.",
  invalid_visit_time: "That visit date and time isn't valid.",
};

async function send(url: string, method: string, body: unknown) {
  const res = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(ERRORS[data.error ?? ""] ?? "Could not save. Please check your connection and try again.");
  }
}

function Choice({
  name,
  value,
  checked,
  onChange,
  children,
  hint,
}: {
  name: string;
  value: string;
  checked: boolean;
  onChange: () => void;
  children: React.ReactNode;
  hint?: string;
}) {
  return (
    <label
      className={cn(
        "flex cursor-pointer items-start gap-2.5 rounded-md border px-3 py-2 text-sm transition-colors",
        checked ? "border-primary bg-brand-soft/60" : "border-border hover:bg-accent",
      )}
    >
      <input type="radio" name={name} value={value} checked={checked} onChange={onChange} className="mt-0.5 accent-[var(--primary)]" />
      <span>
        <span className="font-medium text-foreground">{children}</span>
        {hint ? <span className="block text-xs text-muted-foreground">{hint}</span> : null}
      </span>
    </label>
  );
}

/** "Log outcome": records what happened, settles callbacks, sets the next step. */
function LogOutcomeDialog({
  target,
  open,
  onOpenChange,
}: {
  target: ActionTarget;
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const router = useRouter();
  const uid = useId();
  const [pending, start] = useTransition();
  const [outcome, setOutcome] = useState<Outcome>("interested");
  const [step, setStep] = useState<NextStep>("tomorrow");
  const [picked, setPicked] = useState("");
  const [visitAt, setVisitAt] = useState(toLocalInput(at(2, 11)));
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);

  const leadless = !target.leadId;
  const needsNext = outcome === "no_answer";
  const showNext = !leadless && outcome !== "not_interested" && outcome !== "visit";

  function submit() {
    setError(null);
    const label = OUTCOMES.find((o) => o.value === outcome)!.label;
    const next = showNext ? nextStepDate(step, picked) : null;
    if (showNext && step === "pick" && !next) return setError("Pick a date and time for the next follow-up.");
    if (needsNext && !next) return setError("Pick when to try again.");
    if (outcome === "visit" && !visitAt) return setError("Pick a visit date and time.");

    start(async () => {
      try {
        const text = `Call outcome: ${label}${note.trim() ? ` — ${note.trim()}` : ""}`;
        if (target.leadId) {
          let status: string | undefined;
          if (outcome === "interested" && !ADVANCED.has(target.status ?? "")) status = "interested";
          if (outcome === "thinking" && target.status === "new") status = "contacted";
          if (outcome === "not_interested") status = "lost";
          if (outcome === "visit") status = "site_visit_scheduled";
          await send(`/api/leads/${target.leadId}`, "PATCH", {
            note: text,
            status,
            follow_up_at: next ? next.toISOString() : undefined,
            visit_at: outcome === "visit" ? new Date(visitAt).toISOString() : undefined,
            visit_listing_id: outcome === "visit" && target.listingId ? target.listingId : undefined,
          });
        }
        for (const id of target.callbackIds) {
          await send("/api/callbacks", "PATCH", {
            id,
            status: "completed",
            notes: text,
            next_follow_up_at: next ? next.toISOString() : undefined,
          });
        }
        onOpenChange(false);
        announce(
          outcome === "not_interested"
            ? `${target.name} marked Lost and removed from your queue.`
            : outcome === "visit"
              ? `Site visit booked for ${target.name}.`
              : next
                ? `Logged. ${target.name} is back on your list ${new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(next)}.`
                : `Logged. ${target.name} is done for now.`,
        );
        router.refresh();
      } catch (e) {
        setError((e as Error).message);
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Log outcome · {target.name}</DialogTitle>
          <p className="mt-1 text-sm text-muted-foreground">
            {leadless
              ? "Marks this callback as done."
              : "Saved to the lead's activity timeline."}
            {target.callbackIds.length ? " Their callback request will be marked done." : ""}
          </p>
        </DialogHeader>
        <DialogBody className="space-y-4">
          <fieldset className="space-y-1.5">
            <legend className="mb-1.5 text-sm font-medium">What happened?</legend>
            {OUTCOMES.filter((o) => !leadless || o.value === "interested" || o.value === "thinking" || o.value === "no_answer").map((o) => (
              <Choice
                key={o.value}
                name={`${uid}-outcome`}
                value={o.value}
                checked={outcome === o.value}
                onChange={() => {
                  setOutcome(o.value);
                  if (o.value === "no_answer") setStep("2h");
                }}
                hint={leadless ? undefined : o.hint}
              >
                {o.label}
              </Choice>
            ))}
          </fieldset>

          {outcome === "visit" ? (
            <div>
              <Label htmlFor={`${uid}-visit`}>Visit date and time</Label>
              <input
                id={`${uid}-visit`}
                type="datetime-local"
                value={visitAt}
                onChange={(e) => setVisitAt(e.target.value)}
                className="mt-1 flex h-10 w-full rounded-md border border-border bg-background px-3 text-sm"
              />
              <p className="mt-1 text-xs text-muted-foreground">
                {target.listingId ? "Booked for the property on this enquiry." : "No property is linked to this lead; you can add one on the lead page."}
              </p>
            </div>
          ) : null}

          {showNext ? (
            <fieldset>
              <legend className="mb-1.5 text-sm font-medium">Next follow-up</legend>
              <div className="flex flex-wrap gap-1.5">
                {NEXT_STEPS.filter((s) => !(needsNext && s.value === "none")).map((s) => (
                  <button
                    key={s.value}
                    type="button"
                    aria-pressed={step === s.value}
                    onClick={() => setStep(s.value)}
                    className={cn(
                      "h-8 rounded-md border px-3 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      step === s.value
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-card text-foreground hover:bg-accent",
                    )}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
              {step === "pick" ? (
                <input
                  aria-label="Next follow-up date and time"
                  type="datetime-local"
                  value={picked}
                  onChange={(e) => setPicked(e.target.value)}
                  className="mt-2 flex h-10 w-full rounded-md border border-border bg-background px-3 text-sm"
                />
              ) : null}
            </fieldset>
          ) : null}

          <div>
            <Label htmlFor={`${uid}-note`}>Note (optional)</Label>
            <textarea
              id={`${uid}-note`}
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Wants a higher floor, will visit with family on Sunday"
              className="mt-1 w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
            />
          </div>

          {error ? (
            <p role="alert" className="rounded-md bg-destructive-soft px-3 py-2 text-sm text-destructive">
              {error}
            </p>
          ) : null}
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={pending}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={pending}>
            {pending ? "Saving…" : "Save outcome"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** "Schedule follow-up": move the reminder without logging a call. */
function ScheduleDialog({
  target,
  open,
  onOpenChange,
}: {
  target: ActionTarget;
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const router = useRouter();
  const uid = useId();
  const [pending, start] = useTransition();
  const [step, setStep] = useState<NextStep>("tomorrow");
  const [picked, setPicked] = useState("");
  const [error, setError] = useState<string | null>(null);

  function submit() {
    const next = nextStepDate(step, picked);
    if (!next) return setError("Pick a date and time.");
    setError(null);
    start(async () => {
      try {
        await send(`/api/leads/${target.leadId}`, "PATCH", { follow_up_at: next.toISOString() });
        onOpenChange(false);
        announce(`Follow-up for ${target.name} moved.`);
        router.refresh();
      } catch (e) {
        setError((e as Error).message);
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Schedule follow-up · {target.name}</DialogTitle>
          <p className="mt-1 text-sm text-muted-foreground">Sets the lead&apos;s follow-up reminder.</p>
        </DialogHeader>
        <DialogBody className="space-y-3">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="When">
            {NEXT_STEPS.filter((s) => s.value !== "none").map((s) => (
              <button
                key={s.value}
                type="button"
                aria-pressed={step === s.value}
                onClick={() => setStep(s.value)}
                className={cn(
                  "h-8 rounded-md border px-3 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  step === s.value
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-card text-foreground hover:bg-accent",
                )}
              >
                {s.label}
              </button>
            ))}
          </div>
          {step === "pick" ? (
            <input
              id={`${uid}-when`}
              aria-label="Follow-up date and time"
              type="datetime-local"
              value={picked}
              onChange={(e) => setPicked(e.target.value)}
              className="flex h-10 w-full rounded-md border border-border bg-background px-3 text-sm"
            />
          ) : null}
          {error ? (
            <p role="alert" className="rounded-md bg-destructive-soft px-3 py-2 text-sm text-destructive">
              {error}
            </p>
          ) : null}
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={pending}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={pending}>
            {pending ? "Saving…" : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Record a site visit that has happened (or didn't). */
function VisitResultDialog({
  target,
  open,
  onOpenChange,
}: {
  target: ActionTarget;
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const router = useRouter();
  const uid = useId();
  const [pending, start] = useTransition();
  const [result, setResult] = useState<"interested" | "not_interested" | "no_show">("interested");
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState<string | null>(null);
  const visit = target.visit!;
  const options = [
    { value: "interested" as const, label: "Visited, interested" },
    { value: "not_interested" as const, label: "Visited, not interested" },
    { value: "no_show" as const, label: "Customer didn't come" },
  ];

  function submit() {
    setError(null);
    start(async () => {
      try {
        await send("/api/visits", "PATCH", {
          id: visit.id,
          status: result === "no_show" ? "no_show" : "completed",
          outcome: result,
          feedback: feedback.trim() || undefined,
        });
        if (target.leadId) {
          const label = options.find((o) => o.value === result)!.label;
          await send(`/api/leads/${target.leadId}`, "PATCH", {
            note: `Site visit (${visit.when}): ${label}${feedback.trim() ? ` — ${feedback.trim()}` : ""}`,
          });
        }
        onOpenChange(false);
        announce(`Visit result saved for ${target.name}.`);
        router.refresh();
      } catch (e) {
        setError((e as Error).message);
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>How did the visit go?</DialogTitle>
          <p className="mt-1 text-sm text-muted-foreground">
            {target.name} · {visit.when}
          </p>
        </DialogHeader>
        <DialogBody className="space-y-3">
          <fieldset className="space-y-1.5">
            <legend className="sr-only">Visit result</legend>
            {options.map((o) => (
              <Choice key={o.value} name={`${uid}-r`} value={o.value} checked={result === o.value} onChange={() => setResult(o.value)}>
                {o.label}
              </Choice>
            ))}
          </fieldset>
          <div>
            <Label htmlFor={`${uid}-fb`}>Customer feedback (optional)</Label>
            <textarea
              id={`${uid}-fb`}
              rows={2}
              value={feedback}
              onChange={(e) => setFeedback(e.target.value)}
              className="mt-1 w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
            />
          </div>
          {error ? (
            <p role="alert" className="rounded-md bg-destructive-soft px-3 py-2 text-sm text-destructive">
              {error}
            </p>
          ) : null}
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={pending}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={pending}>
            {pending ? "Saving…" : "Save result"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Logs that the customer confirmed the visit (a note on the lead's timeline). */
function useConfirmVisit(target: ActionTarget) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = () => {
    if (!target.leadId || !target.visit) return;
    setError(null);
    start(async () => {
      try {
        await send(`/api/leads/${target.leadId}`, "PATCH", {
          note: `Site visit for ${target.visit!.when} confirmed with customer`,
        });
        announce(`Visit confirmed with ${target.name}.`);
        router.refresh();
      } catch (e) {
        setError((e as Error).message);
      }
    });
  };
  return { run, pending, error };
}

export function QueueActions({ target }: { target: ActionTarget }) {
  const [logOpen, setLogOpen] = useState(false);
  const [schedOpen, setSchedOpen] = useState(false);
  const [visitOpen, setVisitOpen] = useState(false);
  const confirm = useConfirmVisit(target);

  const callBtn = target.phone ? (
    <Button asChild size="sm" variant={target.primary === "call" ? "default" : "outline"}>
      <a href={`tel:${target.phone}`} aria-label={`Call ${target.name}`}>
        <Phone aria-hidden /> Call
      </a>
    </Button>
  ) : null;

  const waBtn = target.demoPhone || !target.whatsappHref ? (
    <Button
      size="sm"
      variant="outline"
      disabled
      title="Demo contact: WhatsApp is off for sample numbers"
      aria-label={`WhatsApp ${target.name} (off for demo numbers)`}
    >
      <MessageCircle aria-hidden /> <span className="hidden sm:inline">WhatsApp</span>
    </Button>
  ) : (
    <Button asChild size="sm" variant="outline">
      <a href={target.whatsappHref} target="_blank" rel="noreferrer" aria-label={`WhatsApp ${target.name}`}>
        <MessageCircle aria-hidden /> <span className="hidden sm:inline">WhatsApp</span>
      </a>
    </Button>
  );

  return (
    <div className="flex flex-col items-stretch gap-1.5 sm:items-end">
      <div className="flex flex-wrap gap-1.5 sm:justify-end">
        {target.primary === "visit_result" && target.visit ? (
          <Button size="sm" onClick={() => setVisitOpen(true)}>
            <ClipboardCheck aria-hidden /> Record visit result
          </Button>
        ) : null}
        {target.primary === "confirm_visit" && target.visit && target.leadId ? (
          <Button size="sm" onClick={confirm.run} disabled={confirm.pending}>
            <CheckCircle2 aria-hidden /> {confirm.pending ? "Saving…" : "Visit confirmed"}
          </Button>
        ) : null}
        {callBtn}
        {target.leadId ? waBtn : null}
        {target.leadId || target.callbackIds.length ? (
          <Button size="sm" variant="outline" onClick={() => setLogOpen(true)}>
            Log outcome
          </Button>
        ) : null}
        {target.leadId ? (
          <Button size="sm" variant="ghost" onClick={() => setSchedOpen(true)} aria-label={`Schedule follow-up for ${target.name}`}>
            <CalendarClock aria-hidden /> <span className="hidden md:inline">Reschedule</span>
          </Button>
        ) : null}
        {target.primary === "call" && target.visit && !target.visit.needsResult && target.leadId ? (
          <Button size="sm" variant="ghost" onClick={confirm.run} disabled={confirm.pending}>
            {confirm.pending ? "Saving…" : "Visit confirmed"}
          </Button>
        ) : null}
        {target.primary !== "visit_result" && target.visit?.needsResult ? (
          <Button size="sm" variant="ghost" onClick={() => setVisitOpen(true)}>
            Visit result
          </Button>
        ) : null}
      </div>
      {confirm.error ? (
        <p role="alert" className="text-xs text-destructive">
          {confirm.error}
        </p>
      ) : null}
      {logOpen ? <LogOutcomeDialog target={target} open={logOpen} onOpenChange={setLogOpen} /> : null}
      {schedOpen ? <ScheduleDialog target={target} open={schedOpen} onOpenChange={setSchedOpen} /> : null}
      {visitOpen && target.visit ? <VisitResultDialog target={target} open={visitOpen} onOpenChange={setVisitOpen} /> : null}
    </div>
  );
}
