"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import { AlertTriangle, ArrowLeft, ArrowRight, Check, ChevronDown, Loader2, Lock, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, selectClass } from "@/components/leads/field";
import {
  QuotationTemplateMiniPreview,
  QuotationTemplatePreviewButton,
  QuotationTemplatePreviewModal,
} from "@/components/quotations/template-preview";
import { QuotationDocument, type QuotationDocData } from "@/components/quotations/quotation-document";
import {
  QUOTATION_STATUS_ORDER,
  QUOTATION_TEMPLATE_GUIDE,
  quotationStatus,
  sortTemplates,
  templateGuide,
} from "@/components/quotations/template-guide";
import {
  getQuotationTemplate,
  QUOTATION_FIELD_LABELS,
  STANDARD_QUOTATION_TEMPLATES,
  type QuotationFieldKey,
} from "@/lib/quotation";
import { inrCompact } from "@/lib/ui-format";
import { calcQuotationPayable, calcQuotationTotal, cn, formatDate, formatInr, whatsappLink } from "@/lib/utils";

type LeadOption = { id: string; label: string; name: string; phone: string };
type ListingOption = {
  id: string;
  label: string;
  price: number;
  title: string;
  property_code: string;
  locality: string;
  city: string;
  property_type: string;
  bhk: number | null;
  area: number | null;
  area_unit: string | null;
};

type MoneyState = {
  property_price: number;
  negotiated_price: number;
  token_amount: number;
  booking_amount: number;
  brokerage: number;
  registration_charges: number;
  stamp_duty: number;
  maintenance: number;
  parking_charges: number;
  legal_charges: number;
  additional_charges: number;
  discount: number;
  taxes: number;
};
type MoneyKey = keyof MoneyState;

const STEPS = [
  { key: "template", label: "Template" },
  { key: "details", label: "Property & buyer" },
  { key: "price", label: "Price" },
  { key: "terms", label: "Terms" },
  { key: "review", label: "Review & send" },
] as const;
type StepKey = (typeof STEPS)[number]["key"];

/** Charges that add to the total, in the order a buyer reads them. Shown only if the template uses them. */
const CHARGE_KEYS: MoneyKey[] = [
  "brokerage",
  "registration_charges",
  "stamp_duty",
  "legal_charges",
  "taxes",
  "parking_charges",
  "maintenance",
  "additional_charges",
];

/** Plain labels and one-line help for the form. The document keeps the catalogue labels. */
const MONEY_UI: Partial<Record<MoneyKey, { label: string; help?: string }>> = {
  property_price: { label: "Listed price", help: "Filled in from the property. Change it only if the listing is out of date." },
  negotiated_price: { label: "Offer price", help: "The price you are quoting to this buyer." },
  token_amount: { label: "Token amount", help: "Paid upfront to hold the property." },
  booking_amount: { label: "Booking amount", help: "Paid after the token, usually within a few days." },
  brokerage: { label: "Brokerage", help: "Usually 1% to 2% of the price." },
  registration_charges: { label: "Registration", help: "Set by the state. Often a flat fee or about 1%." },
  stamp_duty: { label: "Stamp duty", help: "Set by the state. Usually 5% to 7%, often lower for women buyers." },
  legal_charges: { label: "Legal / documentation" },
  taxes: { label: "GST / taxes", help: "For example 18% GST on brokerage." },
  parking_charges: { label: "Parking", help: "Covered parking, if charged separately." },
  maintenance: { label: "Maintenance (advance)", help: "Often 12 months paid upfront at possession." },
  additional_charges: { label: "Other charges" },
  discount: { label: "Discount", help: "Taken off the total." },
};

/** Which step owns each field, so an error sends the user to the right place. */
const FIELD_STEP: Record<string, StepKey> = {
  listing_id: "details",
  recipient_whatsapp: "details",
  negotiated_price: "price",
  discount: "price",
  token_amount: "price",
  validity_date: "terms",
};

const DIGITS = (s: string) => s.replace(/\D/g, "");

export function QuotationForm({
  mode,
  initial,
  leads,
  listings,
  templates,
  dealerName,
  dealerPhone,
  cancelHref,
}: {
  mode: "create" | "edit";
  initial?: Record<string, unknown>;
  leads: LeadOption[];
  listings: ListingOption[];
  templates: { id: string; name: string; description?: string }[];
  dealerName?: string;
  dealerPhone?: string;
  cancelHref?: string;
}) {
  const router = useRouter();
  const topRef = useRef<HTMLDivElement>(null);
  const [pending, start] = useTransition();
  const [pendingKind, setPendingKind] = useState<"save" | "send" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [step, setStep] = useState<StepKey>(mode === "edit" ? "review" : "template");
  const [previewTemplateId, setPreviewTemplateId] = useState<string | null>(null);
  const [templateId, setTemplateId] = useState<string>(String(initial?.template_id || "professional"));
  const [listingId, setListingId] = useState(String(initial?.listing_id || ""));
  const [leadId, setLeadId] = useState(String(initial?.lead_id || ""));
  const [recipientName, setRecipientName] = useState(String(initial?.recipient_name || ""));
  const [recipientWhatsapp, setRecipientWhatsapp] = useState(String(initial?.recipient_whatsapp || ""));
  const [paymentTerms, setPaymentTerms] = useState(
    String(initial?.payment_terms || getQuotationTemplate(templateId).defaultPaymentTerms),
  );
  const [terms, setTerms] = useState(String(initial?.terms || getQuotationTemplate(templateId).defaultTerms));
  const [specialInstructions, setSpecialInstructions] = useState(String(initial?.special_instructions || ""));
  const [possessionTimeline, setPossessionTimeline] = useState(String(initial?.possession_timeline || ""));
  const [dealerNotes, setDealerNotes] = useState(String(initial?.dealer_notes || ""));
  const [includeVisitInvite, setIncludeVisitInvite] = useState(
    Boolean(initial?.include_visit_invite) || templateId === "visit_ready",
  );
  const [validityDate, setValidityDate] = useState(
    String(initial?.validity_date || "").slice(0, 10) ||
      new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
  );
  const [status, setStatus] = useState(String(initial?.status || "draft"));
  const [values, setValues] = useState<MoneyState>({
    property_price: Number(initial?.property_price || 0),
    negotiated_price: Number(initial?.negotiated_price || initial?.property_price || 0),
    token_amount: Number(initial?.token_amount || 0),
    booking_amount: Number(initial?.booking_amount || 0),
    brokerage: Number(initial?.brokerage || 0),
    registration_charges: Number(initial?.registration_charges || 0),
    stamp_duty: Number(initial?.stamp_duty || 0),
    maintenance: Number(initial?.maintenance || 0),
    parking_charges: Number(initial?.parking_charges || 0),
    legal_charges: Number(initial?.legal_charges || 0),
    additional_charges: Number(initial?.additional_charges || 0),
    discount: Number(initial?.discount || 0),
    taxes: Number(initial?.taxes || 0),
  });

  const template = useMemo(() => getQuotationTemplate(templateId), [templateId]);
  const guide = templateGuide(templateId);
  const has = (k: QuotationFieldKey) => template.fields.includes(k);
  const selectedListing = useMemo(() => listings.find((l) => l.id === listingId) || null, [listings, listingId]);
  const total = useMemo(() => calcQuotationTotal(values), [values]);
  const payable = useMemo(
    () => calcQuotationPayable(total, values.token_amount, values.booking_amount),
    [total, values.token_amount, values.booking_amount],
  );
  const catalog = sortTemplates(
    templates.length
      ? templates
      : STANDARD_QUOTATION_TEMPLATES.map((t) => ({ id: t.id, name: t.name, description: t.description })),
  );
  const chargeKeys = CHARGE_KEYS.filter((k) => has(k));
  const chargesTotal = chargeKeys.reduce((s, k) => s + values[k], 0);
  const [showCharges, setShowCharges] = useState(() => CHARGE_KEYS.some((k) => Number(initial?.[k] || 0) > 0));
  const stepIndex = STEPS.findIndex((s) => s.key === step);
  const today = new Date().toISOString().slice(0, 10);
  const validityPast = Boolean(validityDate) && validityDate < today;
  const waDigits = DIGITS(recipientWhatsapp);
  // Amounts left over from another template still count in the total. Surface them so the sum adds up.
  const hiddenKeys = (Object.keys(values) as MoneyKey[]).filter(
    (k) => k !== "property_price" && k !== "negotiated_price" && values[k] > 0 && !has(k as QuotationFieldKey),
  );

  function setMoney(key: MoneyKey, raw: string) {
    const n = Number(raw.replace(/[^\d.]/g, "") || 0);
    setValues((v) => ({ ...v, [key]: Number.isFinite(n) ? n : 0 }));
    if (errors[key]) setErrors((e) => ({ ...e, [key]: "" }));
  }

  function applyTemplate(nextId: string) {
    const prev = getQuotationTemplate(templateId);
    const next = getQuotationTemplate(nextId);
    setTemplateId(nextId);
    // Swap in the new template's defaults only where the user hasn't written their own.
    if (!paymentTerms.trim() || paymentTerms === prev.defaultPaymentTerms) setPaymentTerms(next.defaultPaymentTerms);
    if (!terms.trim() || terms === prev.defaultTerms) setTerms(next.defaultTerms);
    setIncludeVisitInvite(nextId === "visit_ready" ? true : templateId === "visit_ready" ? false : includeVisitInvite);
  }

  function buildPayload(nextStatus?: string) {
    return {
      ...values,
      lead_id: leadId || null,
      listing_id: listingId || null,
      template_id: templateId,
      status: nextStatus || status,
      validity_date: validityDate || null,
      payment_terms: paymentTerms || null,
      special_instructions: specialInstructions || null,
      terms: terms || null,
      possession_timeline: possessionTimeline || null,
      dealer_notes: dealerNotes || null,
      recipient_name: recipientName || null,
      recipient_whatsapp: recipientWhatsapp || null,
      include_visit_invite: includeVisitInvite || templateId === "visit_ready",
      id: initial?.id,
    };
  }

  /* ───────── validation, per step ───────── */

  function stepErrors(s: StepKey): Record<string, string> {
    const e: Record<string, string> = {};
    if (s === "details") {
      if (!listingId) e.listing_id = "Pick the property this quotation is for.";
      if (waDigits && (waDigits.length < 10 || waDigits.length > 13))
        e.recipient_whatsapp = "Enter a 10-digit mobile number, with or without +91.";
    }
    if (s === "price") {
      if (!(values.negotiated_price > 0)) e.negotiated_price = "Enter the price you are quoting.";
      const before = values.negotiated_price + chargesTotal;
      if (values.discount > before) e.discount = "Discount can't be more than the price plus charges.";
      if ((has("token_amount") || has("booking_amount")) && values.token_amount + values.booking_amount > total && total > 0)
        e.token_amount = "Token and booking together can't be more than the total.";
    }
    if (s === "terms") {
      if (!validityDate) e.validity_date = "Pick how long this price holds.";
    }
    return e;
  }

  function allErrors() {
    return { ...stepErrors("details"), ...stepErrors("price"), ...stepErrors("terms") };
  }

  function go(next: StepKey) {
    setStep(next);
    setError(null);
    topRef.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  }

  function showErrors(e: Record<string, string>) {
    setErrors(e);
    const first = Object.keys(e)[0];
    const target = first ? FIELD_STEP[first] : undefined;
    if (target && target !== step) setStep(target);
    setTimeout(() => document.getElementById(first)?.focus(), 60);
  }

  function next() {
    const e = stepErrors(step);
    if (Object.keys(e).length) return showErrors(e);
    setErrors({});
    go(STEPS[Math.min(stepIndex + 1, STEPS.length - 1)].key);
  }

  async function save(opts?: { openWhatsApp?: boolean; nextStatus?: string }) {
    setError(null);
    const e = allErrors();
    if (opts?.openWhatsApp && !waDigits) e.recipient_whatsapp = "Add the buyer's WhatsApp number to send.";
    if (Object.keys(e).length) {
      showErrors(e);
      setError("A few details need fixing before this can be saved.");
      return null;
    }

    const payload = buildPayload(opts?.nextStatus);
    try {
      const res = await fetch("/api/quotations", {
        method: mode === "create" ? "POST" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not save the quotation. Try again.");
        return null;
      }
      return data.quotation as Record<string, unknown>;
    } catch {
      setError("No connection. Your details are still here, try saving again.");
      return null;
    }
  }

  function onSave() {
    setPendingKind("save");
    start(async () => {
      const quotation = await save();
      setPendingKind(null);
      if (quotation?.id) {
        router.push(`/portal/quotations/${quotation.id}`);
        router.refresh();
      }
    });
  }

  function onSend() {
    setPendingKind("send");
    start(async () => {
      const quotation = await save({ openWhatsApp: true, nextStatus: "sent" });
      setPendingKind(null);
      if (!quotation) return;
      const listing = listings.find((l) => l.id === String(quotation.listing_id || listingId));
      const messageLines = [
        `*Property Quotation — ${quotation.quotation_number}*`,
        getQuotationTemplate(String(quotation.template_id || templateId)).name,
        "",
        recipientName ? `Dear ${recipientName},` : "Hello,",
        "Please find the quotation for the property below:",
        "",
        listing
          ? `🏠 *Property:* ${listing.title} (${listing.property_code}) · ${listing.locality}, ${listing.city}`
          : null,
        `💰 *Offered price:* ${formatInr(Number(quotation.negotiated_price || values.negotiated_price))}`,
        `🧾 *Quotation total:* ${formatInr(Number(quotation.total || total))}`,
        validityDate ? `Valid till: ${validityDate}` : null,
        paymentTerms ? `Payment terms: ${paymentTerms}` : null,
        includeVisitInvite || templateId === "visit_ready"
          ? "\n📅 Happy to schedule a site visit — reply with a preferred slot."
          : null,
        "",
        dealerName ? `— ${dealerName}` : "— Sambhaal dealer",
        dealerPhone ? `Call / WhatsApp: ${dealerPhone}` : null,
      ]
        .filter(Boolean)
        .join("\n");
      window.open(whatsappLink(recipientWhatsapp, messageLines), "_blank", "noopener,noreferrer");
      router.push(`/portal/quotations/${quotation.id}`);
      router.refresh();
    });
  }

  const docData: QuotationDocData = {
    quotation_number: String(initial?.quotation_number || "New quotation"),
    template_id: templateId,
    status,
    recipient_name: recipientName || null,
    recipient_whatsapp: recipientWhatsapp || null,
    property_code: selectedListing?.property_code,
    property_title: selectedListing?.title,
    property_locality: selectedListing?.locality,
    property_city: selectedListing?.city,
    property_type: selectedListing?.property_type,
    bhk: selectedListing?.bhk,
    area: selectedListing?.area,
    area_unit: selectedListing?.area_unit,
    dealer_name: dealerName,
    dealer_phone: dealerPhone,
    ...values,
    total,
    payment_terms: has("payment_terms") ? paymentTerms || null : null,
    validity_date: validityDate || null,
    possession_timeline: has("possession_timeline") ? possessionTimeline || null : null,
    special_instructions: has("special_instructions") ? specialInstructions || null : null,
    terms: terms || null,
    include_visit_invite: includeVisitInvite,
    created_at: initial?.created_at ? String(initial.created_at) : null,
  };

  const moneyField = (key: MoneyKey, opts?: { required?: boolean; className?: string }) => {
    const ui = MONEY_UI[key] || { label: QUOTATION_FIELD_LABELS[key as QuotationFieldKey] };
    const v = values[key];
    return (
      <Field
        key={key}
        id={key}
        label={ui.label}
        required={opts?.required}
        error={errors[key] || undefined}
        help={v > 0 ? `${formatInr(v)}${v >= 1e5 ? ` · ${inrCompact(v)}` : ""}` : ui.help}
        className={opts?.className}
      >
        <div className="relative">
          <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-muted-foreground">
            ₹
          </span>
          <Input
            id={key}
            inputMode="numeric"
            autoComplete="off"
            value={v ? String(v) : ""}
            placeholder="0"
            onChange={(e) => setMoney(key, e.target.value)}
            aria-invalid={errors[key] ? true : undefined}
            aria-describedby={errors[key] ? `${key}-error` : undefined}
            className={cn("pl-7 tabular-nums", errors[key] && "border-destructive")}
          />
        </div>
      </Field>
    );
  };

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (step === "review") onSave();
        else next();
      }}
    >
      <div ref={topRef} className="scroll-mt-20 space-y-5">
        <Stepper step={step} onStep={(s) => go(s)} />

        <div className={cn("grid gap-5", step !== "review" && step !== "template" && "lg:grid-cols-[minmax(0,1fr)_300px]")}>
          <div className="overflow-hidden rounded-xl border border-border bg-card">
            <div className="space-y-5 p-5 sm:p-6">
              {/* ───────── 1. Template ───────── */}
              {step === "template" ? (
                <>
                  <StepIntro title="What kind of quotation is this?">
                    Each template is laid out for a different moment in the deal. You can switch later; your prices stay.
                  </StepIntro>
                  <div role="radiogroup" aria-label="Quotation template" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {catalog.map((t) => {
                      const g = QUOTATION_TEMPLATE_GUIDE[t.id];
                      const active = templateId === t.id;
                      return (
                        <div
                          key={t.id}
                          className={cn(
                            "group relative flex flex-col rounded-lg border bg-card p-3 transition-colors",
                            active ? "border-primary ring-1 ring-primary" : "border-border hover:border-muted-foreground",
                          )}
                        >
                          <button
                            type="button"
                            role="radio"
                            aria-checked={active}
                            onClick={() => applyTemplate(t.id)}
                            className="flex flex-1 flex-col text-left focus-visible:outline-none after:absolute after:inset-0 after:rounded-lg focus-visible:after:ring-2 focus-visible:after:ring-ring"
                          >
                            <QuotationTemplateMiniPreview templateId={t.id} />
                            <span className="mt-3 flex items-center justify-between gap-2">
                              <span className="font-medium text-foreground">{g?.short || t.name}</span>
                              <span
                                className={cn(
                                  "grid h-4 w-4 shrink-0 place-items-center rounded-full border",
                                  active ? "border-primary bg-primary text-primary-foreground" : "border-border",
                                )}
                                aria-hidden
                              >
                                {active ? <Check className="h-3 w-3" /> : null}
                              </span>
                            </span>
                            <span className="mt-1 text-sm text-muted-foreground">{g?.bestFor || t.description}</span>
                            {g ? (
                              <span className="mt-2 flex flex-wrap gap-1">
                                {g.structure.map((s) => (
                                  <span key={s} className="rounded-sm bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">
                                    {s}
                                  </span>
                                ))}
                              </span>
                            ) : null}
                          </button>
                          <div className="relative z-10 mt-2 flex justify-end">
                            <QuotationTemplatePreviewButton templateId={t.id} onPreview={setPreviewTemplateId} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              ) : null}

              {/* ───────── 2. Property & buyer ───────── */}
              {step === "details" ? (
                <>
                  <StepIntro title="Which property, and who is it for?">
                    Fields marked <span className="text-destructive">*</span> are needed. The rest can be added any time.
                  </StepIntro>
                  <Field
                    id="listing_id"
                    label="Property"
                    required
                    error={errors.listing_id || undefined}
                    help={listings.length ? "From your Properties. The listed price fills in on the next step." : undefined}
                  >
                    {listings.length ? (
                      <select
                        id="listing_id"
                        value={listingId}
                        aria-invalid={errors.listing_id ? true : undefined}
                        className={cn(selectClass, errors.listing_id && "border-destructive")}
                        onChange={(e) => {
                          const nextId = e.target.value;
                          setListingId(nextId);
                          setErrors((er) => ({ ...er, listing_id: "" }));
                          const listing = listings.find((l) => l.id === nextId);
                          if (listing) {
                            setValues((v) => ({ ...v, property_price: listing.price, negotiated_price: listing.price }));
                          }
                        }}
                      >
                        <option value="">Choose a property…</option>
                        {listings.map((l) => (
                          <option key={l.id} value={l.id}>
                            {l.label}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <p className="rounded-md border border-dashed border-border px-3 py-3 text-sm text-muted-foreground">
                        No active properties yet.{" "}
                        <Link href="/portal/properties/new" className="font-medium text-primary hover:underline">
                          Add a property
                        </Link>{" "}
                        first, then come back to quote it.
                      </p>
                    )}
                  </Field>
                  {selectedListing ? <ListingSummary l={selectedListing} /> : null}

                  <div className="space-y-4 border-t border-border pt-5">
                    <div>
                      <h3 className="text-sm font-semibold text-foreground">Buyer</h3>
                      <p className="text-sm text-muted-foreground">Pick a lead to fill this in, or type the details.</p>
                    </div>
                    <Field id="lead_id" label="Lead">
                      <select
                        id="lead_id"
                        value={leadId}
                        className={selectClass}
                        onChange={(e) => {
                          const nextId = e.target.value;
                          setLeadId(nextId);
                          const lead = leads.find((l) => l.id === nextId);
                          if (lead) {
                            setRecipientName(lead.name);
                            setRecipientWhatsapp(lead.phone);
                            setErrors((er) => ({ ...er, recipient_whatsapp: "" }));
                          }
                        }}
                      >
                        <option value="">Not linked to a lead</option>
                        {leads.map((l) => (
                          <option key={l.id} value={l.id}>
                            {l.label}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <div className="grid gap-4 md:grid-cols-2">
                      <Field id="recipient_name" label="Buyer name" help="Printed as “Prepared for” on the quotation.">
                        <Input
                          id="recipient_name"
                          value={recipientName}
                          onChange={(e) => setRecipientName(e.target.value)}
                          placeholder="e.g. Priya Sharma"
                          autoComplete="off"
                        />
                      </Field>
                      <NeededField
                        id="recipient_whatsapp"
                        label="WhatsApp number"
                        note="needed to send"
                        error={errors.recipient_whatsapp || undefined}
                        help="You can save without it. Add it before sending on WhatsApp."
                      >
                        <Input
                          id="recipient_whatsapp"
                          type="tel"
                          inputMode="tel"
                          value={recipientWhatsapp}
                          onChange={(e) => {
                            setRecipientWhatsapp(e.target.value);
                            if (errors.recipient_whatsapp) setErrors((er) => ({ ...er, recipient_whatsapp: "" }));
                          }}
                          placeholder="+91 98XXX XXXXX"
                          aria-invalid={errors.recipient_whatsapp ? true : undefined}
                          className={cn(errors.recipient_whatsapp && "border-destructive")}
                        />
                      </NeededField>
                    </div>
                  </div>
                </>
              ) : null}

              {/* ───────── 3. Price ───────── */}
              {step === "price" ? (
                <>
                  <StepIntro title="Set the price">
                    Only the offer price is needed. Add charges if you want the buyer to see the full, all-in cost.
                  </StepIntro>
                  <div className="grid gap-4 md:grid-cols-2">
                    {moneyField("property_price")}
                    {moneyField("negotiated_price", { required: true })}
                  </div>

                  {has("token_amount") || has("booking_amount") ? (
                    <SubSection
                      title="Advance payments"
                      note="Paid before the agreement. They are not added to the total; they come off the balance."
                    >
                      <div className="grid gap-4 md:grid-cols-2">
                        {has("token_amount") ? moneyField("token_amount") : null}
                        {has("booking_amount") ? moneyField("booking_amount") : null}
                      </div>
                    </SubSection>
                  ) : null}

                  {chargeKeys.length ? (
                    <div className="rounded-lg border border-border">
                      <button
                        type="button"
                        onClick={() => setShowCharges((s) => !s)}
                        aria-expanded={showCharges}
                        aria-controls="charges-panel"
                        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <span>
                          <span className="block text-sm font-medium text-foreground">
                            Charges and taxes
                            <span className="ml-1.5 text-xs font-normal text-muted-foreground">optional</span>
                          </span>
                          <span className="block text-xs text-muted-foreground">
                            {chargesTotal > 0
                              ? `${formatInr(chargesTotal)} added to the total`
                              : `${chargeKeys.length} available in this template. Leave blank if not charged.`}
                          </span>
                        </span>
                        <ChevronDown
                          className={cn("h-4 w-4 shrink-0 text-muted-foreground transition-transform", showCharges && "rotate-180")}
                          aria-hidden
                        />
                      </button>
                      {showCharges ? (
                        <div id="charges-panel" className="grid gap-4 border-t border-border p-4 md:grid-cols-2">
                          {chargeKeys.map((k) => moneyField(k))}
                        </div>
                      ) : null}
                    </div>
                  ) : null}

                  {has("discount") ? <div className="grid gap-4 md:grid-cols-2">{moneyField("discount")}</div> : null}

                  {hiddenKeys.length ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-warning-soft px-3 py-2.5 text-sm">
                      <span className="text-foreground">
                        {hiddenKeys.map((k) => MONEY_UI[k]?.label || k).join(", ")} from another template{" "}
                        {hiddenKeys.length === 1 ? "is" : "are"} still saved on this quote but not shown in a {guide.short.toLowerCase()}.
                      </span>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setValues((v) => ({ ...v, ...Object.fromEntries(hiddenKeys.map((k) => [k, 0])) }))}
                      >
                        Clear them
                      </Button>
                    </div>
                  ) : null}

                  <div className="lg:hidden">
                    <TotalCard total={total} values={values} payable={payable} />
                  </div>
                </>
              ) : null}

              {/* ───────── 4. Terms ───────── */}
              {step === "terms" ? (
                <>
                  <StepIntro title="Terms and notes">
                    We&apos;ve filled in standard wording for a {guide.short.toLowerCase()}. Edit anything that doesn&apos;t fit this deal.
                  </StepIntro>
                  <div className="grid gap-4 md:grid-cols-2">
                    <Field
                      id="validity_date"
                      label="Price valid till"
                      required
                      error={errors.validity_date || undefined}
                      help={
                        validityPast
                          ? "This date has passed. The buyer will see an expired quote."
                          : "Set to 14 days from today by default."
                      }
                    >
                      <Input
                        id="validity_date"
                        type="date"
                        value={validityDate}
                        onChange={(e) => {
                          setValidityDate(e.target.value);
                          if (errors.validity_date) setErrors((er) => ({ ...er, validity_date: "" }));
                        }}
                        aria-invalid={errors.validity_date ? true : undefined}
                        className={cn((errors.validity_date || validityPast) && "border-warning")}
                      />
                    </Field>
                    {has("possession_timeline") ? (
                      <Field id="possession_timeline" label="Possession">
                        <Input
                          id="possession_timeline"
                          value={possessionTimeline}
                          onChange={(e) => setPossessionTimeline(e.target.value)}
                          placeholder="e.g. Ready to move, or Dec 2027"
                        />
                      </Field>
                    ) : null}
                  </div>

                  {has("payment_terms") ? (
                    <Field id="payment_terms" label="Payment terms" help="How and when the buyer pays. Printed on the quotation and the WhatsApp message.">
                      <Textarea id="payment_terms" rows={2} value={paymentTerms} onChange={setPaymentTerms} />
                    </Field>
                  ) : null}

                  {has("special_instructions") ? (
                    <Field id="special_instructions" label="Note for the buyer" help="Shown on the quotation. Good for what makes this property or offer special.">
                      <Textarea
                        id="special_instructions"
                        rows={3}
                        value={specialInstructions}
                        onChange={setSpecialInstructions}
                        placeholder="e.g. Park-facing unit on the 14th floor. One covered parking slot included."
                      />
                    </Field>
                  ) : null}

                  <Field id="terms" label="Terms & conditions" help="Prefilled from the template.">
                    <Textarea id="terms" rows={3} value={terms} onChange={setTerms} />
                  </Field>

                  {templateId === "visit_ready" ? (
                    <p className="flex items-start gap-2 rounded-lg bg-muted px-3 py-2.5 text-sm text-muted-foreground">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
                      A site-visit invite is always included with this template.
                    </p>
                  ) : (
                    <label className="flex items-start gap-2.5 rounded-lg border border-border px-3 py-2.5 text-sm text-foreground">
                      <input
                        type="checkbox"
                        checked={includeVisitInvite}
                        onChange={(e) => setIncludeVisitInvite(e.target.checked)}
                        className="mt-0.5 h-4 w-4 accent-[var(--primary)]"
                      />
                      <span>
                        Invite them for a site visit
                        <span className="block text-xs text-muted-foreground">Adds a line to the WhatsApp message asking for a preferred slot.</span>
                      </span>
                    </label>
                  )}

                  <div className="space-y-1.5 rounded-lg border border-dashed border-border p-4">
                    <label htmlFor="dealer_notes" className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                      <Lock className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
                      Private note
                      <span className="text-xs font-normal text-muted-foreground">optional</span>
                    </label>
                    <Textarea
                      id="dealer_notes"
                      rows={2}
                      value={dealerNotes}
                      onChange={setDealerNotes}
                      placeholder="e.g. Owner may accept ₹2.28 Cr for a quick close"
                    />
                    <p className="text-xs text-muted-foreground">Only you and your team see this. Never printed or sent.</p>
                  </div>
                </>
              ) : null}

              {/* ───────── 5. Review ───────── */}
              {step === "review" ? (
                <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
                  <div className="min-w-0 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold text-foreground">What the buyer will see</h3>
                      <span className="text-xs text-muted-foreground">{guide.short}</span>
                    </div>
                    <div className="rounded-xl bg-muted p-2 sm:p-4">
                      <QuotationDocument data={docData} />
                    </div>
                  </div>
                  <div className="space-y-4">
                    <ReviewChecks
                      listing={selectedListing}
                      hasWhatsapp={Boolean(waDigits)}
                      validityPast={validityPast}
                      offer={values.negotiated_price}
                      hiddenAmounts={hiddenKeys.length > 0}
                      onEdit={go}
                    />
                    <dl className="divide-y divide-border rounded-lg border border-border">
                      <ReviewRow label="Template" onEdit={() => go("template")}>
                        {guide.short}
                      </ReviewRow>
                      <ReviewRow label="Buyer" onEdit={() => go("details")}>
                        {[recipientName, recipientWhatsapp].filter(Boolean).join(" · ") || "Not added"}
                      </ReviewRow>
                      <ReviewRow label="Total" onEdit={() => go("price")}>
                        <span className="font-medium tabular-nums">{formatInr(total)}</span>
                        {payable !== total ? (
                          <span className="block text-xs text-muted-foreground">Balance after advances {formatInr(payable)}</span>
                        ) : null}
                      </ReviewRow>
                      <ReviewRow label="Valid till" onEdit={() => go("terms")}>
                        {validityDate ? formatDate(validityDate) : "Not set"}
                      </ReviewRow>
                    </dl>
                    <Field
                      id="status"
                      label="Stage"
                      hideOptional
                      help={
                        mode === "create"
                          ? "Saving keeps it as a draft. Sending on WhatsApp marks it as sent."
                          : quotationStatus(status).help
                      }
                    >
                      <select id="status" value={status} onChange={(e) => setStatus(e.target.value)} className={selectClass}>
                        {QUOTATION_STATUS_ORDER.map((s) => (
                          <option key={s} value={s}>
                            {quotationStatus(s).label}
                          </option>
                        ))}
                      </select>
                    </Field>
                  </div>
                </div>
              ) : null}
            </div>

            {error ? (
              <p className="mx-5 mb-4 rounded-md bg-destructive-soft px-3 py-2 text-sm text-destructive sm:mx-6" role="alert">
                {error}
              </p>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-5 py-3 sm:px-6">
              <span className="text-sm text-muted-foreground">
                Step {stepIndex + 1} of {STEPS.length}
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {stepIndex > 0 ? (
                  <Button type="button" variant="ghost" onClick={() => go(STEPS[stepIndex - 1].key)}>
                    <ArrowLeft /> Back
                  </Button>
                ) : (
                  <Button asChild variant="ghost">
                    <Link href={cancelHref || "/portal/quotations"}>Cancel</Link>
                  </Button>
                )}
                {step === "review" ? (
                  <>
                    <Button type="button" variant="outline" disabled={pending} onClick={onSave}>
                      {pendingKind === "save" ? <Loader2 className="animate-spin" /> : null}
                      {mode === "create" ? "Save quotation" : "Save changes"}
                    </Button>
                    <Button type="button" disabled={pending} onClick={onSend}>
                      {pendingKind === "send" ? <Loader2 className="animate-spin" /> : <Send />}
                      Save &amp; send on WhatsApp
                    </Button>
                  </>
                ) : (
                  <>
                    {mode === "edit" ? (
                      <Button type="button" variant="outline" disabled={pending} onClick={onSave}>
                        {pendingKind === "save" ? <Loader2 className="animate-spin" /> : null}
                        Save changes
                      </Button>
                    ) : null}
                    <Button type="button" onClick={next}>
                      {step === "terms" ? "Review" : "Continue"} <ArrowRight />
                    </Button>
                  </>
                )}
              </div>
            </div>
          </div>

          {step !== "review" && step !== "template" ? (
            <aside className="hidden lg:block">
              <div className="sticky top-20 space-y-3">
                <TotalCard total={total} values={values} payable={payable} />
                <div className="rounded-xl border border-border bg-card p-4 text-sm">
                  <p className="text-xs text-muted-foreground">Template</p>
                  <p className="font-medium text-foreground">{guide.short}</p>
                  {selectedListing ? (
                    <>
                      <p className="mt-3 text-xs text-muted-foreground">Property</p>
                      <p className="font-medium text-foreground">{selectedListing.title}</p>
                      <p className="text-xs text-muted-foreground">{selectedListing.property_code}</p>
                    </>
                  ) : null}
                  {recipientName ? (
                    <>
                      <p className="mt-3 text-xs text-muted-foreground">Buyer</p>
                      <p className="font-medium text-foreground">{recipientName}</p>
                    </>
                  ) : null}
                </div>
              </div>
            </aside>
          ) : null}
        </div>
      </div>

      {previewTemplateId ? (
        <QuotationTemplatePreviewModal
          templateId={previewTemplateId}
          onClose={() => setPreviewTemplateId(null)}
          onUse={() => {
            applyTemplate(previewTemplateId);
            setPreviewTemplateId(null);
          }}
        />
      ) : null}
    </form>
  );
}

/* ───────────────────────── pieces ───────────────────────── */

function Stepper({ step, onStep }: { step: StepKey; onStep: (s: StepKey) => void }) {
  const current = STEPS.findIndex((s) => s.key === step);
  return (
    <nav aria-label="Quotation steps">
      <ol className="flex items-center gap-2">
        {STEPS.map((s, i) => {
          const done = i < current;
          const isCurrent = i === current;
          return (
            <li key={s.key} className={cn("flex min-w-0 items-center gap-2", i < STEPS.length - 1 && "flex-1")}>
              <button
                type="button"
                onClick={() => onStep(s.key)}
                aria-current={isCurrent ? "step" : undefined}
                className="group flex min-w-0 items-center gap-2 rounded-md py-1 pr-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span
                  className={cn(
                    "grid h-7 w-7 shrink-0 place-items-center rounded-full border text-xs font-medium tabular-nums transition-colors",
                    isCurrent
                      ? "border-primary bg-primary text-primary-foreground"
                      : done
                        ? "border-primary bg-brand-soft text-brand-soft-foreground"
                        : "border-border bg-card text-muted-foreground group-hover:text-foreground",
                  )}
                >
                  {done ? <Check className="h-3.5 w-3.5" aria-hidden /> : i + 1}
                </span>
                <span
                  className={cn(
                    "hidden truncate text-sm md:block",
                    isCurrent ? "font-medium text-foreground" : "text-muted-foreground group-hover:text-foreground",
                  )}
                >
                  {s.label}
                </span>
              </button>
              {i < STEPS.length - 1 ? (
                <span className={cn("h-px min-w-3 flex-1", done ? "bg-primary" : "bg-border")} aria-hidden />
              ) : null}
            </li>
          );
        })}
      </ol>
      <p className="mt-2 text-sm font-medium text-foreground md:hidden">{STEPS[current].label}</p>
    </nav>
  );
}

function StepIntro({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <h2 className="text-base font-semibold tracking-tight text-foreground">{title}</h2>
      <p className="mt-0.5 text-sm text-muted-foreground">{children}</p>
    </div>
  );
}

function SubSection({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <div className="space-y-3 border-t border-border pt-5">
      <div>
        <h3 className="text-sm font-semibold text-foreground">
          {title}
          <span className="ml-1.5 text-xs font-normal text-muted-foreground">optional</span>
        </h3>
        {note ? <p className="text-xs text-muted-foreground">{note}</p> : null}
      </div>
      {children}
    </div>
  );
}

/** A field that's optional to save but needed for a specific action (e.g. sending). */
function NeededField({
  id,
  label,
  note,
  error,
  help,
  children,
}: {
  id: string;
  label: string;
  note: string;
  error?: string;
  help?: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="text-sm font-medium text-foreground">
        {label}
        <span className="ml-1.5 text-xs font-normal text-muted-foreground">{note}</span>
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-xs text-destructive" role="alert">
          {error}
        </p>
      ) : help ? (
        <p className="text-xs text-muted-foreground">{help}</p>
      ) : null}
    </div>
  );
}

function Textarea({
  id,
  value,
  onChange,
  rows = 3,
  placeholder,
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  rows?: number;
  placeholder?: string;
}) {
  return (
    <textarea
      id={id}
      rows={rows}
      value={value}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground shadow-xs placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    />
  );
}

function ListingSummary({ l }: { l: ListingOption }) {
  return (
    <div className="flex items-start justify-between gap-3 rounded-lg bg-muted px-4 py-3 text-sm">
      <div className="min-w-0">
        <p className="font-medium text-foreground">{l.title}</p>
        <p className="text-muted-foreground">
          {[l.property_code, l.locality, l.city].filter(Boolean).join(" · ")}
        </p>
        <p className="text-muted-foreground">
          {[
            l.property_type,
            l.bhk != null ? `${Number(l.bhk)} BHK` : null,
            l.area != null ? `${Number(l.area).toLocaleString("en-IN")} ${l.area_unit || "sq ft"}` : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </div>
      <p className="shrink-0 font-semibold tabular-nums text-foreground">{inrCompact(l.price)}</p>
    </div>
  );
}

function TotalCard({ total, values, payable }: { total: number; values: MoneyState; payable: number }) {
  const advances = values.token_amount + values.booking_amount;
  return (
    <div className="rounded-xl border border-border bg-card p-4" aria-live="polite">
      <p className="text-xs text-muted-foreground">All-in total</p>
      <p className="text-2xl font-semibold tracking-tight tabular-nums text-foreground">{formatInr(total)}</p>
      <p className="mt-0.5 text-xs text-muted-foreground">Offer price plus charges, minus discount.</p>
      {advances > 0 ? (
        <div className="mt-3 space-y-1 border-t border-border pt-3 text-sm">
          {values.token_amount > 0 ? (
            <p className="flex justify-between gap-3 text-muted-foreground">
              Token <span className="tabular-nums text-foreground">{formatInr(values.token_amount)}</span>
            </p>
          ) : null}
          {values.booking_amount > 0 ? (
            <p className="flex justify-between gap-3 text-muted-foreground">
              Booking <span className="tabular-nums text-foreground">{formatInr(values.booking_amount)}</span>
            </p>
          ) : null}
          <p className="flex justify-between gap-3 font-medium text-foreground">
            Balance <span className="tabular-nums">{formatInr(payable)}</span>
          </p>
        </div>
      ) : null}
    </div>
  );
}

function ReviewChecks({
  listing,
  hasWhatsapp,
  validityPast,
  offer,
  hiddenAmounts,
  onEdit,
}: {
  hiddenAmounts: boolean;
  listing: ListingOption | null;
  hasWhatsapp: boolean;
  validityPast: boolean;
  offer: number;
  onEdit: (s: StepKey) => void;
}) {
  const items: { text: string; step: StepKey; blocking: boolean }[] = [];
  if (!listing) items.push({ text: "Pick a property", step: "details", blocking: true });
  if (!(offer > 0)) items.push({ text: "Enter the offer price", step: "price", blocking: true });
  if (hiddenAmounts)
    items.push({ text: "Amounts from another template are still in the total", step: "price", blocking: false });
  if (!hasWhatsapp) items.push({ text: "Add a WhatsApp number to send", step: "details", blocking: false });
  if (validityPast) items.push({ text: "Validity date has passed", step: "terms", blocking: false });
  if (!items.length) {
    return (
      <p className="flex items-center gap-2 rounded-lg bg-success-soft px-3 py-2.5 text-sm text-success">
        <Check className="h-4 w-4 shrink-0" aria-hidden /> Ready to save and send
      </p>
    );
  }
  return (
    <ul className="space-y-1 rounded-lg bg-warning-soft px-3 py-2.5 text-sm">
      {items.map((it) => (
        <li key={it.text} className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-2 text-foreground">
            <AlertTriangle className="h-4 w-4 shrink-0 text-warning" aria-hidden />
            {it.text}
          </span>
          <Button type="button" variant="link" size="sm" className="h-auto px-0" onClick={() => onEdit(it.step)}>
            Fix
          </Button>
        </li>
      ))}
    </ul>
  );
}

function ReviewRow({ label, onEdit, children }: { label: string; onEdit: () => void; children: ReactNode }) {
  return (
    <div className="flex items-start gap-3 px-4 py-2.5">
      <dt className="w-20 shrink-0 text-sm text-muted-foreground">{label}</dt>
      <dd className="min-w-0 flex-1 break-words text-sm text-foreground">{children}</dd>
      <Button type="button" variant="ghost" size="sm" className="h-7 shrink-0 px-2" onClick={onEdit}>
        Edit
      </Button>
    </div>
  );
}
