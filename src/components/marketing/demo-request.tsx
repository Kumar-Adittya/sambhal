"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { DEMO_BOOKING_URL, DEMO_REQUEST_ENDPOINT } from "./site-config";

/**
 * "Book a demo": every trigger opens one shared on-site form (DemoRequestDialog),
 * which must be mounted once per page. The form POSTs JSON to
 * NEXT_PUBLIC_DEMO_REQUEST_ENDPOINT and shows success only on a 2xx response.
 * With no endpoint configured, triggers fall back to DEMO_BOOKING_URL so the
 * site never pretends to have saved a request.
 */

const OPEN_EVENT = "sambhal:open-demo-request";
export const DEMO_FORM_ENABLED = DEMO_REQUEST_ENDPOINT !== "";

/** Opens the shared form from custom triggers (e.g. links styled by another page). */
export function openDemoRequest(placement = "page") {
  if (!DEMO_FORM_ENABLED) {
    window.location.href = DEMO_BOOKING_URL;
    return;
  }
  window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: { placement } }));
}

type TriggerProps = {
  className?: string;
  children: React.ReactNode;
  /** Where on the page the button sits, sent along with the request. */
  placement?: string;
};

export function BookDemoButton({ className, children, placement = "page" }: TriggerProps) {
  if (!DEMO_FORM_ENABLED) {
    return (
      <a href={DEMO_BOOKING_URL} className={className}>
        {children}
      </a>
    );
  }
  return (
    <button
      type="button"
      className={className}
      aria-haspopup="dialog"
      onClick={() => window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: { placement } }))}
    >
      {children}
    </button>
  );
}

type Fields = { name: string; phone: string; email: string; agency_name: string; city: string };
type Errors = Partial<Record<keyof Fields | "contact", string>>;
type Phase = "editing" | "submitting" | "success";

const EMPTY: Fields = { name: "", phone: "", email: "", agency_name: "", city: "" };
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function validate(f: Fields): Errors {
  const e: Errors = {};
  const phoneDigits = f.phone.replace(/\D/g, "");
  if (f.name.trim().length < 2) e.name = "Please enter your name.";
  if (f.phone.trim() && (phoneDigits.length < 10 || phoneDigits.length > 15)) e.phone = "Enter a 10-digit mobile number, or include the country code.";
  if (f.email.trim() && !EMAIL_RE.test(f.email.trim())) e.email = "This email address doesn't look right.";
  if (!f.phone.trim() && !f.email.trim()) e.contact = "Add a phone number or an email so we can reach you.";
  return e;
}

export function DemoRequestDialog({ scopeClassName = "" }: { scopeClassName?: string }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const [open, setOpen] = useState(false);
  const [fields, setFields] = useState<Fields>(EMPTY);
  const [errors, setErrors] = useState<Errors>({});
  const [phase, setPhase] = useState<Phase>("editing");
  const [submitError, setSubmitError] = useState<string | null>(null);
  const placementRef = useRef("page");
  const triggerRef = useRef<HTMLElement | null>(null);
  const uid = useId();
  const id = (k: string) => `${uid}-${k}`;

  useEffect(() => {
    const onOpen = (ev: Event) => {
      placementRef.current = (ev as CustomEvent<{ placement?: string }>).detail?.placement || "page";
      triggerRef.current = document.activeElement as HTMLElement | null;
      setOpen(true);
    };
    window.addEventListener(OPEN_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_EVENT, onOpen);
  }, []);

  // /pricing and other entry points redirect here with ?book-demo=…
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (!params.has("book-demo")) return;
    const placement = params.get("book-demo") || "pricing";
    window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: { placement } }));
    params.delete("book-demo");
    const next = `${window.location.pathname}${params.toString() ? `?${params}` : ""}${window.location.hash}`;
    window.history.replaceState({}, "", next);
  }, []);

  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      requestAnimationFrame(() => formRef.current?.querySelector<HTMLInputElement>("input[name=name]")?.focus());
    }
    if (!open && d.open) d.close();
  }, [open]);

  const close = useCallback(() => {
    setOpen(false);
    // Start fresh next time once a request went through; keep a draft otherwise.
    if (phase === "success") {
      setFields(EMPTY);
      setPhase("editing");
    }
    setErrors({});
    setSubmitError(null);
    triggerRef.current?.focus?.();
  }, [phase]);

  const set = (k: keyof Fields) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const v = e.target.value;
    setFields((f) => ({ ...f, [k]: v }));
    if (errors[k] || ((k === "phone" || k === "email") && errors.contact)) {
      setErrors((old) => {
        const next = { ...old };
        delete next[k];
        if (k === "phone" || k === "email") delete next.contact;
        return next;
      });
    }
  };

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (phase === "submitting") return;
    setSubmitError(null);
    const found = validate(fields);
    setErrors(found);
    if (Object.keys(found).length) {
      const first = (["name", "phone", "email"] as const).find((k) => found[k] || (k === "phone" && found.contact));
      if (first) formRef.current?.querySelector<HTMLInputElement>(`input[name=${first}]`)?.focus();
      return;
    }
    const honeypot = (formRef.current?.elements.namedItem("company_website") as HTMLInputElement | null)?.value || "";
    setPhase("submitting");
    try {
      const res = await fetch(DEMO_REQUEST_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: fields.name.trim(),
          phone: fields.phone.trim() || null,
          email: fields.email.trim() || null,
          agency_name: fields.agency_name.trim() || null,
          city: fields.city.trim() || null,
          source_path: `${window.location.pathname}#${placementRef.current}`,
          company_website: honeypot,
        }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { fields?: Errors };
        if (res.status === 400 && data.fields && Object.keys(data.fields).length) {
          setErrors(data.fields);
          setPhase("editing");
          return;
        }
        throw new Error(res.status === 429 ? "rate" : "server");
      }
      setPhase("success");
    } catch (err) {
      setPhase("editing");
      setSubmitError(
        err instanceof Error && err.message === "rate"
          ? "Too many tries in a short time. Please wait a minute and send it again."
          : "We couldn't send your details just now, and nothing was saved. Please check your connection and try again.",
      );
    }
  }

  const firstName = fields.name.trim().split(/\s+/)[0] || "";
  const reachOn = [fields.phone.trim(), fields.email.trim()].filter(Boolean).join(" or ");
  const contactErr = errors.contact;

  return (
    <dialog
      ref={dialogRef}
      className={`mk-dialog mk-demo-dialog ${scopeClassName}`}
      aria-labelledby={id("title")}
      aria-describedby={id("desc")}
      onClose={close}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="relative p-6 sm:p-8">
        <button
          type="button"
          onClick={close}
          className="absolute right-4 top-4 grid h-9 w-9 place-items-center rounded-full text-[var(--mk-soft)] hover:bg-[var(--mk-canvas)] hover:text-[var(--mk-ink)]"
          aria-label="Close"
        >
          <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
            <path d="M3.5 3.5l9 9m0-9l-9 9" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
        </button>

        {phase === "success" ? (
          <div className="py-6 text-center" role="status" aria-live="polite">
            <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-[var(--mk-green-soft)] text-[var(--mk-green)]">
              <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M5 12.5l4.2 4L19 7" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
            <h2 id={id("title")} className="mt-5 text-[1.6rem] leading-tight">
              Thanks{firstName ? `, ${firstName}` : ""}. You&apos;re on our list.
            </h2>
            <p id={id("desc")} className="mx-auto mt-2 max-w-[22rem] text-[var(--mk-soft)]">
              Someone from the Sambhaal team will contact you{reachOn ? ` on ${reachOn}` : ""} to set up a time that suits you.
            </p>
            <button type="button" onClick={close} className="mk-btn mk-btn-primary mt-7">
              Done
            </button>
          </div>
        ) : (
          <>
            <h2 id={id("title")} className="pr-10 text-[1.6rem] leading-tight">
              Book a demo
            </h2>
            <p id={id("desc")} className="mt-1.5 text-[0.95rem] text-[var(--mk-soft)]">
              A short call, with the kind of properties you sell. Tell us how to reach you.
            </p>

            <form ref={formRef} noValidate onSubmit={onSubmit} className="mt-6 grid gap-4">
              <Field label="Your name" htmlFor={id("name")} error={errors.name} errorId={id("name-err")}>
                <input
                  id={id("name")}
                  name="name"
                  autoComplete="name"
                  required
                  aria-required="true"
                  aria-invalid={Boolean(errors.name)}
                  aria-describedby={errors.name ? id("name-err") : undefined}
                  value={fields.name}
                  onChange={set("name")}
                  className="mk-input"
                  maxLength={120}
                />
              </Field>

              <fieldset className="grid gap-4 sm:grid-cols-2" aria-describedby={id("contact-hint")}>
                <legend className="sr-only">How should we contact you? Phone or email, at least one.</legend>
                <Field label="Phone" hint="Mobile or WhatsApp" htmlFor={id("phone")} error={errors.phone} errorId={id("phone-err")}>
                  <input
                    id={id("phone")}
                    name="phone"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    placeholder="10-digit mobile"
                    aria-invalid={Boolean(errors.phone || contactErr)}
                    aria-describedby={[errors.phone && id("phone-err"), contactErr && id("contact-err")].filter(Boolean).join(" ") || undefined}
                    value={fields.phone}
                    onChange={set("phone")}
                    className="mk-input"
                    maxLength={20}
                  />
                </Field>
                <Field label="Email" htmlFor={id("email")} error={errors.email} errorId={id("email-err")}>
                  <input
                    id={id("email")}
                    name="email"
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    placeholder="you@agency.in"
                    aria-invalid={Boolean(errors.email || contactErr)}
                    aria-describedby={[errors.email && id("email-err"), contactErr && id("contact-err")].filter(Boolean).join(" ") || undefined}
                    value={fields.email}
                    onChange={set("email")}
                    className="mk-input"
                    maxLength={200}
                  />
                </Field>
              </fieldset>
              {contactErr ? (
                <p id={id("contact-err")} className="-mt-2 text-[0.82rem] font-medium text-[#b42318]" role="alert">
                  {contactErr}
                </p>
              ) : (
                <p id={id("contact-hint")} className="-mt-2 text-[0.82rem] text-[var(--mk-faint)]">
                  Phone or email, whichever you prefer. One is enough.
                </p>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Agency name" optional htmlFor={id("agency")}>
                  <input id={id("agency")} name="agency_name" autoComplete="organization" value={fields.agency_name} onChange={set("agency_name")} className="mk-input" maxLength={160} />
                </Field>
                <Field label="City" optional htmlFor={id("city")}>
                  <input id={id("city")} name="city" autoComplete="address-level2" value={fields.city} onChange={set("city")} className="mk-input" maxLength={80} />
                </Field>
              </div>

              {/* Spam trap: hidden from people and assistive tech. */}
              <div aria-hidden="true" className="absolute left-[-9999px] top-auto h-px w-px overflow-hidden">
                <label>
                  Leave this empty
                  <input name="company_website" tabIndex={-1} autoComplete="off" defaultValue="" />
                </label>
              </div>

              {submitError && (
                <p className="rounded-xl bg-[#fef3f2] px-4 py-3 text-[0.88rem] text-[#b42318]" role="alert">
                  {submitError}
                </p>
              )}

              <button type="submit" className="mk-btn mk-btn-primary mt-1 w-full" disabled={phase === "submitting"} aria-disabled={phase === "submitting"}>
                {phase === "submitting" ? (
                  <>
                    <span className="mk-spinner" aria-hidden="true" />
                    Sending…
                  </>
                ) : (
                  "Request a demo"
                )}
              </button>
              <p className="text-[0.8rem] leading-relaxed text-[var(--mk-faint)]">
                We&apos;ll only use these details to contact you about a Sambhaal demo. See our{" "}
                <Link href="/privacy" className="mk-link" target="_blank">
                  privacy policy
                </Link>
                .
              </p>
            </form>
          </>
        )}
      </div>
    </dialog>
  );
}

function Field({
  label,
  hint,
  optional,
  htmlFor,
  error,
  errorId,
  children,
}: {
  label: string;
  hint?: string;
  optional?: boolean;
  htmlFor: string;
  error?: string;
  errorId?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="grid content-start gap-1.5">
      <label htmlFor={htmlFor} className="flex items-baseline justify-between gap-2 text-[0.88rem] font-medium">
        <span>{label}</span>
        {(optional || hint) && <span className="text-[0.78rem] font-normal text-[var(--mk-faint)]">{optional ? "Optional" : hint}</span>}
      </label>
      {children}
      {error && (
        <p id={errorId} className="text-[0.82rem] font-medium text-[#b42318]">
          {error}
        </p>
      )}
    </div>
  );
}
