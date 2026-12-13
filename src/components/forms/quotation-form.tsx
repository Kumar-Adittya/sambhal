"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  QuotationTemplateMiniPreview,
  QuotationTemplatePreviewButton,
  QuotationTemplatePreviewModal,
} from "@/components/quotations/template-preview";
import {
  getQuotationTemplate,
  QUOTATION_FIELD_LABELS,
  STANDARD_QUOTATION_TEMPLATES,
  type QuotationFieldKey,
  type QuotationTemplateId,
} from "@/lib/quotation";
import { calcQuotationPayable, calcQuotationTotal, formatInr, whatsappLink } from "@/lib/utils";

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

const MONEY_KEYS: QuotationFieldKey[] = [
  "property_price",
  "negotiated_price",
  "token_amount",
  "booking_amount",
  "brokerage",
  "registration_charges",
  "stamp_duty",
  "maintenance",
  "parking_charges",
  "legal_charges",
  "additional_charges",
  "taxes",
  "discount",
];

export function QuotationForm({
  mode,
  initial,
  leads,
  listings,
  templates,
  dealerName,
  dealerPhone,
}: {
  mode: "create" | "edit";
  initial?: Record<string, unknown>;
  leads: LeadOption[];
  listings: ListingOption[];
  templates: { id: string; name: string; description?: string }[];
  dealerName?: string;
  dealerPhone?: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [previewTemplateId, setPreviewTemplateId] = useState<string | null>(null);
  const [templateId, setTemplateId] = useState<string>(
    String(initial?.template_id || "professional"),
  );
  const [listingId, setListingId] = useState(String(initial?.listing_id || ""));
  const [leadId, setLeadId] = useState(String(initial?.lead_id || ""));
  const [recipientName, setRecipientName] = useState(
    String(initial?.recipient_name || ""),
  );
  const [recipientWhatsapp, setRecipientWhatsapp] = useState(
    String(initial?.recipient_whatsapp || ""),
  );
  const [paymentTerms, setPaymentTerms] = useState(
    String(initial?.payment_terms || getQuotationTemplate(templateId).defaultPaymentTerms),
  );
  const [terms, setTerms] = useState(
    String(initial?.terms || getQuotationTemplate(templateId).defaultTerms),
  );
  const [specialInstructions, setSpecialInstructions] = useState(
    String(initial?.special_instructions || ""),
  );
  const [possessionTimeline, setPossessionTimeline] = useState(
    String(initial?.possession_timeline || ""),
  );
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
  const selectedListing = useMemo(
    () => listings.find((l) => l.id === listingId) || null,
    [listings, listingId],
  );
  const total = useMemo(() => calcQuotationTotal(values), [values]);
  const payable = useMemo(
    () => calcQuotationPayable(total, values.token_amount, values.booking_amount),
    [total, values.token_amount, values.booking_amount],
  );
  const catalog = templates.length
    ? templates
    : STANDARD_QUOTATION_TEMPLATES.map((t) => ({
        id: t.id,
        name: t.name,
        description: t.description,
      }));

  function applyTemplate(nextId: string) {
    const next = getQuotationTemplate(nextId);
    setTemplateId(nextId);
    setPaymentTerms(next.defaultPaymentTerms);
    setTerms(next.defaultTerms);
    setIncludeVisitInvite(nextId === "visit_ready");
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

  async function save(opts?: { openWhatsApp?: boolean; nextStatus?: string }) {
    setError(null);
    if (!listingId) {
      setError("Select a property from your inventory.");
      return null;
    }
    if (opts?.openWhatsApp && !recipientWhatsapp.replace(/\D/g, "")) {
      setError("Enter a WhatsApp number to send the quotation.");
      return null;
    }

    const payload = buildPayload(opts?.nextStatus);
    const res = await fetch("/api/quotations", {
      method: mode === "create" ? "POST" : "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Could not save quotation.");
      return null;
    }
    return data.quotation as Record<string, unknown>;
  }

  return (
    <form
      className="space-y-6"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const quotation = await save();
          if (quotation?.id) {
            router.push(`/portal/quotations/${quotation.id}`);
            router.refresh();
          }
        });
      }}
    >
      <section className="space-y-3">
        <h3 className="text-base font-semibold tracking-tight text-foreground">1. Choose template</h3>
        <p className="text-sm text-[var(--muted-foreground)]">
          Tap a card to select, or use the eye icon to preview style and theme first.
        </p>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {catalog.map((t) => {
            const meta = getQuotationTemplate(t.id);
            const active = templateId === t.id;
            return (
              <div
                key={t.id}
                className={`relative rounded-lg border p-3 text-left transition ${
                  active
                    ? "border-[var(--primary)] bg-[var(--brand-soft)]"
                    : "border-[var(--border)] hover:border-[var(--primary)]"
                }`}
              >
                <div className="absolute right-2 top-2 z-10">
                  <QuotationTemplatePreviewButton
                    templateId={t.id}
                    onPreview={setPreviewTemplateId}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => applyTemplate(t.id)}
                  className="w-full pr-10 text-left"
                >
                  <QuotationTemplateMiniPreview templateId={t.id} />
                  <p className="mt-3 font-medium">{t.name}</p>
                  <p className="mt-1 text-xs text-[var(--muted-foreground)]">
                    {t.description || meta.description}
                  </p>
                  <p className="mt-2 text-[10px] uppercase tracking-wide text-[var(--primary)]">
                    {meta.theme.mood}
                  </p>
                </button>
              </div>
            );
          })}
        </div>
        {previewTemplateId && (
          <QuotationTemplatePreviewModal
            templateId={previewTemplateId}
            onClose={() => setPreviewTemplateId(null)}
            onUse={() => {
              applyTemplate(previewTemplateId);
              setPreviewTemplateId(null);
            }}
          />
        )}
      </section>

      <section className="grid gap-4 md:grid-cols-2">
        <div className="md:col-span-2">
          <h3 className="text-base font-semibold tracking-tight text-foreground">2. Property from inventory</h3>
        </div>
        <div className="md:col-span-2">
          <Label htmlFor="listing_id">Inventory property</Label>
          <select
            id="listing_id"
            value={listingId}
            className="mt-1 flex h-10 w-full rounded-md border border-[var(--border)] px-3 text-sm"
            onChange={(e) => {
              const next = e.target.value;
              setListingId(next);
              const listing = listings.find((l) => l.id === next);
              if (listing) {
                setValues((v) => ({
                  ...v,
                  property_price: listing.price,
                  negotiated_price: listing.price,
                }));
              }
            }}
          >
            <option value="">Select property…</option>
            {listings.map((l) => (
              <option key={l.id} value={l.id}>
                {l.label}
              </option>
            ))}
          </select>
          {selectedListing && (
            <div className="mt-3 rounded-lg border border-[var(--border)] bg-[var(--muted)] p-3 text-sm">
              <p className="font-medium">{selectedListing.title}</p>
              <p className="text-[var(--muted-foreground)]">
                {[selectedListing.property_code, selectedListing.locality, selectedListing.city]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              <p className="text-[var(--muted-foreground)]">
                {[
                  selectedListing.property_type,
                  selectedListing.bhk != null ? `${selectedListing.bhk} BHK` : null,
                  selectedListing.area != null
                    ? `${selectedListing.area} ${selectedListing.area_unit || "sqft"}`
                    : null,
                  formatInr(selectedListing.price),
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </div>
          )}
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-2">
        <div className="md:col-span-2">
          <h3 className="text-base font-semibold tracking-tight text-foreground">
            3. Send to WhatsApp number
          </h3>
          <p className="text-sm text-[var(--muted-foreground)]">
            Pick an existing lead or type any interested buyer&apos;s WhatsApp number.
          </p>
        </div>
        <div>
          <Label htmlFor="lead_id">Lead (optional)</Label>
          <select
            id="lead_id"
            value={leadId}
            className="mt-1 flex h-10 w-full rounded-md border border-[var(--border)] px-3 text-sm"
            onChange={(e) => {
              const next = e.target.value;
              setLeadId(next);
              const lead = leads.find((l) => l.id === next);
              if (lead) {
                setRecipientName(lead.name);
                setRecipientWhatsapp(lead.phone);
              }
            }}
          >
            <option value="">— Manual recipient —</option>
            {leads.map((l) => (
              <option key={l.id} value={l.id}>
                {l.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <Label htmlFor="status">Status</Label>
          <select
            id="status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="mt-1 flex h-10 w-full rounded-md border border-[var(--border)] px-3 text-sm"
          >
            {["draft", "sent", "viewed", "accepted", "rejected", "expired", "revised"].map(
              (s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ),
            )}
          </select>
        </div>
        <div>
          <Label htmlFor="recipient_name">Recipient name</Label>
          <Input
            id="recipient_name"
            value={recipientName}
            onChange={(e) => setRecipientName(e.target.value)}
            placeholder="Buyer / visitor name"
          />
        </div>
        <div>
          <Label htmlFor="recipient_whatsapp">WhatsApp number</Label>
          <Input
            id="recipient_whatsapp"
            value={recipientWhatsapp}
            onChange={(e) => setRecipientWhatsapp(e.target.value)}
            placeholder="9198XXXXXXXX"
          />
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-2">
        <div className="md:col-span-2">
          <h3 className="text-base font-semibold tracking-tight text-foreground">
            4. Quotation fields
            <span className="ml-2 text-sm font-sans font-normal text-[var(--muted-foreground)]">
              ({template.name})
            </span>
          </h3>
        </div>

        {MONEY_KEYS.filter((key) => template.fields.includes(key)).map((key) => (
          <div key={key}>
            <Label htmlFor={key}>{QUOTATION_FIELD_LABELS[key]}</Label>
            <Input
              id={key}
              type="number"
              value={values[key as keyof MoneyState]}
              onChange={(e) =>
                setValues((v) => ({
                  ...v,
                  [key]: Number(e.target.value || 0),
                }))
              }
            />
          </div>
        ))}

        {template.fields.includes("validity_date") && (
          <div>
            <Label htmlFor="validity_date">{QUOTATION_FIELD_LABELS.validity_date}</Label>
            <Input
              id="validity_date"
              type="date"
              value={validityDate}
              onChange={(e) => setValidityDate(e.target.value)}
            />
          </div>
        )}

        {template.fields.includes("payment_terms") && (
          <div className="md:col-span-2">
            <Label htmlFor="payment_terms">{QUOTATION_FIELD_LABELS.payment_terms}</Label>
            <Input
              id="payment_terms"
              value={paymentTerms}
              onChange={(e) => setPaymentTerms(e.target.value)}
            />
          </div>
        )}

        {template.fields.includes("possession_timeline") && (
          <div className="md:col-span-2">
            <Label htmlFor="possession_timeline">
              {QUOTATION_FIELD_LABELS.possession_timeline}
            </Label>
            <Input
              id="possession_timeline"
              value={possessionTimeline}
              onChange={(e) => setPossessionTimeline(e.target.value)}
              placeholder="e.g. Ready to move / Dec 2027"
            />
          </div>
        )}

        {template.fields.includes("special_instructions") && (
          <div className="md:col-span-2">
            <Label htmlFor="special_instructions">
              {QUOTATION_FIELD_LABELS.special_instructions}
            </Label>
            <textarea
              id="special_instructions"
              value={specialInstructions}
              onChange={(e) => setSpecialInstructions(e.target.value)}
              className="mt-1 min-h-24 w-full rounded-md border border-[var(--border)] bg-transparent px-3 py-2 text-sm"
            />
          </div>
        )}

        {template.fields.includes("terms") && (
          <div className="md:col-span-2">
            <Label htmlFor="terms">{QUOTATION_FIELD_LABELS.terms}</Label>
            <textarea
              id="terms"
              value={terms}
              onChange={(e) => setTerms(e.target.value)}
              className="mt-1 min-h-24 w-full rounded-md border border-[var(--border)] bg-transparent px-3 py-2 text-sm"
            />
          </div>
        )}

        <div className="md:col-span-2">
          <Label htmlFor="dealer_notes">{QUOTATION_FIELD_LABELS.dealer_notes}</Label>
          <textarea
            id="dealer_notes"
            value={dealerNotes}
            onChange={(e) => setDealerNotes(e.target.value)}
            className="mt-1 min-h-20 w-full rounded-md border border-[var(--border)] bg-transparent px-3 py-2 text-sm"
            placeholder="Not shared on WhatsApp exports"
          />
        </div>

        {(template.fields.includes("include_visit_invite") ||
          templateId === ("visit_ready" as QuotationTemplateId)) && (
          <label className="md:col-span-2 flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={includeVisitInvite}
              onChange={(e) => setIncludeVisitInvite(e.target.checked)}
            />
            Include site-visit invite in WhatsApp message
          </label>
        )}

        <div className="md:col-span-2 space-y-2 rounded-lg bg-[var(--brand-soft)] p-4">
          <div>
            <p className="text-sm text-[var(--muted-foreground)]">Total consideration</p>
            <p className="text-xl font-semibold tracking-tight text-foreground">{formatInr(total)}</p>
            <p className="mt-1 text-xs text-[var(--muted-foreground)]">
              Property price plus charges, without token or booking advances.
            </p>
          </div>
          {(values.token_amount > 0 || values.booking_amount > 0) && (
            <div className="border-t border-[var(--border)] pt-2 text-sm">
              {values.token_amount > 0 && (
                <p className="text-[var(--muted-foreground)]">
                  Token (advance): <span className="font-medium text-foreground">{formatInr(values.token_amount)}</span>
                </p>
              )}
              {values.booking_amount > 0 && (
                <p className="text-[var(--muted-foreground)]">
                  Booking (advance): <span className="font-medium text-foreground">{formatInr(values.booking_amount)}</span>
                </p>
              )}
              <p className="mt-1 font-medium text-foreground">
                Balance payable: {formatInr(payable)}
              </p>
            </div>
          )}
        </div>
      </section>

      {error && (
        <p className="rounded-md border border-destructive bg-destructive-soft px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : mode === "create" ? "Save quotation" : "Save changes"}
        </Button>
        <Button
          type="button"
          variant="secondary"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const quotation = await save({ openWhatsApp: true, nextStatus: "sent" });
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
            })
          }
        >
          Save & send on WhatsApp
        </Button>
      </div>
    </form>
  );
}
