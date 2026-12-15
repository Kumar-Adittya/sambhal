import type { ReactNode } from "react";
import {
  quotationAdvanceItems,
  quotationLineItems,
  type QuotationExportInput,
  type QuotationFieldKey,
} from "@/lib/quotation";
import { calcQuotationPayable, cn, formatDate, formatInr } from "@/lib/utils";
import { templateGuide } from "./template-guide";

/**
 * The generated quotation, as the buyer reads it. One component, five structures: each template
 * leads with what matters for its purpose (see template-guide.ts). Colour stays on the product's
 * tokens; templates differ by hierarchy and sections, not by palette.
 */
export type QuotationDocData = QuotationExportInput & {
  created_at?: string | null;
};

type Line = { key: QuotationFieldKey | "unlisted"; label: string; amount: number };

const GOVT: QuotationFieldKey[] = ["registration_charges", "stamp_duty", "legal_charges", "taxes"];
const UPKEEP: string[] = ["parking_charges", "maintenance", "additional_charges", "unlisted"];

function lines(q: QuotationDocData) {
  const all = quotationLineItems(q) as Line[];
  const base = all.find((l) => l.key === "negotiated_price" || l.key === "property_price");
  const discount = all.find((l) => l.key === "discount");
  const charges = all.filter((l) => l !== base && l !== discount && l.amount > 0);
  // Older quotes can carry amounts from a different template that this layout doesn't itemise.
  // Show the difference as one line so the document always adds up to the saved total.
  const shown =
    (base?.amount || 0) + charges.reduce((s, c) => s + c.amount, 0) - (discount?.amount || 0);
  const gap = Math.round(Number(q.total || 0) - shown);
  if (gap > 0) charges.push({ key: "unlisted", label: "Other charges", amount: gap });
  return {
    base,
    discount: discount && discount.amount > 0 ? discount : undefined,
    charges,
    advances: quotationAdvanceItems(q) as Line[],
    payable: calcQuotationPayable(q.total, q.token_amount, q.booking_amount),
  };
}

function propertyName(q: QuotationDocData) {
  return q.property_title || "Property to be confirmed";
}

function place(q: QuotationDocData) {
  return [q.property_locality, q.property_city].filter(Boolean).join(", ");
}

function specs(q: QuotationDocData) {
  return [
    q.property_type || null,
    q.bhk != null ? `${Number(q.bhk)} BHK` : null,
    q.area != null ? `${Number(q.area).toLocaleString("en-IN")} ${q.area_unit || "sq ft"}` : null,
  ].filter(Boolean) as string[];
}

function money(n: number, sign?: "-") {
  return `${sign === "-" ? "− " : ""}${formatInr(n)}`;
}

export function QuotationDocument({
  data,
  className,
}: {
  data: QuotationDocData;
  className?: string;
}) {
  const layout = templateGuide(data.template_id).layout;
  return (
    <article
      className={cn(
        "overflow-hidden rounded-xl border border-border bg-card text-sm text-foreground shadow-xs",
        className,
      )}
      aria-label={`Quotation ${data.quotation_number}`}
    >
      {layout === "formal" ? <Formal q={data} /> : null}
      {layout === "offer" ? <Offer q={data} /> : null}
      {layout === "proposal" ? <Proposal q={data} /> : null}
      {layout === "visit" ? <Visit q={data} /> : null}
      {layout === "estimate" ? <Estimate q={data} /> : null}
    </article>
  );
}

/* ───────────────────────── shared pieces ───────────────────────── */

function Eyebrow({ children }: { children: ReactNode }) {
  return <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{children}</p>;
}

function SectionTitle({ children }: { children: ReactNode }) {
  return <h4 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{children}</h4>;
}

function Meta({ q }: { q: QuotationDocData }) {
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-xs sm:text-right sm:[&>dd]:text-right">
      <dt className="text-muted-foreground">Quote no.</dt>
      <dd className="whitespace-nowrap font-mono">{q.quotation_number}</dd>
      <dt className="text-muted-foreground">Date</dt>
      <dd>{formatDate(q.created_at || new Date())}</dd>
      <dt className="text-muted-foreground">Valid till</dt>
      <dd>{q.validity_date ? formatDate(q.validity_date) : "Not set"}</dd>
    </dl>
  );
}

function Dealer({ q }: { q: QuotationDocData }) {
  return (
    <div className="min-w-0">
      <p className="truncate text-base font-semibold tracking-tight">{q.dealer_name || "Your agency"}</p>
      {q.dealer_phone ? <p className="text-xs text-muted-foreground">Call / WhatsApp {q.dealer_phone}</p> : null}
    </div>
  );
}

function Row({
  label,
  value,
  strong,
  muted,
  className,
}: {
  label: ReactNode;
  value: ReactNode;
  strong?: boolean;
  muted?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("flex items-baseline justify-between gap-4 py-1.5", className)}>
      <span className={cn(muted ? "text-muted-foreground" : "", strong && "font-semibold")}>{label}</span>
      <span className={cn("shrink-0 tabular-nums", strong && "font-semibold", muted && "text-muted-foreground")}>
        {value}
      </span>
    </div>
  );
}

function Advances({ q }: { q: QuotationDocData }) {
  const { advances, payable } = lines(q);
  if (!advances.length) return null;
  return (
    <div className="rounded-lg bg-muted px-4 py-2">
      {advances.map((a) => (
        <Row key={a.key} label={`Less ${a.label.toLowerCase()} (advance)`} value={money(a.amount, "-")} muted />
      ))}
      <Row label="Balance payable" value={formatInr(payable)} strong className="border-t border-border pt-2" />
    </div>
  );
}

function TextBlock({ title, children }: { title: string; children?: string | null }) {
  if (!children) return null;
  return (
    <section className="space-y-1">
      <SectionTitle>{title}</SectionTitle>
      <p className="whitespace-pre-line leading-relaxed text-foreground">{children}</p>
    </section>
  );
}

function Fine({ children }: { children?: string | null }) {
  if (!children) return null;
  return (
    <section className="space-y-1 border-t border-border pt-4">
      <SectionTitle>Terms &amp; conditions</SectionTitle>
      <p className="whitespace-pre-line text-xs leading-relaxed text-muted-foreground">{children}</p>
    </section>
  );
}

function Signature({ label, sub }: { label: string; sub?: string | null }) {
  return (
    <div className="min-w-0 flex-1">
      <div className="h-10 border-b border-border" />
      <p className="mt-1.5 text-xs font-medium">{label}</p>
      {sub ? <p className="truncate text-xs text-muted-foreground">{sub}</p> : null}
    </div>
  );
}

/* ───────────────────────── Formal quotation ───────────────────────── */
// Letterhead, bill-to, numbered itemised table, totals, terms, signatory.

function Formal({ q }: { q: QuotationDocData }) {
  const { base, discount, charges } = lines(q);
  const rows: Line[] = [...(base ? [base] : []), ...charges];
  return (
    <div className="space-y-5 p-5 sm:p-7">
      <header className="flex flex-col gap-4 border-b-2 border-foreground pb-4 sm:flex-row sm:items-start sm:justify-between">
        <Dealer q={q} />
        <div className="space-y-1 sm:text-right">
          <p className="text-lg font-semibold tracking-tight">Quotation</p>
          <Meta q={q} />
        </div>
      </header>

      <div className="grid gap-4 sm:grid-cols-2">
        <section className="space-y-0.5">
          <SectionTitle>Prepared for</SectionTitle>
          <p className="font-medium">{q.recipient_name || "Buyer"}</p>
          {q.recipient_whatsapp ? <p className="text-xs text-muted-foreground">{q.recipient_whatsapp}</p> : null}
        </section>
        <section className="space-y-0.5">
          <SectionTitle>Property</SectionTitle>
          <p className="font-medium">
            {propertyName(q)}
            {q.property_code ? <span className="ml-1 font-normal text-muted-foreground">({q.property_code})</span> : null}
          </p>
          <p className="text-xs text-muted-foreground">{[place(q), ...specs(q)].filter(Boolean).join(" · ")}</p>
        </section>
      </div>

      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-y border-border text-left text-xs text-muted-foreground">
            <th scope="col" className="w-10 py-2 font-medium">#</th>
            <th scope="col" className="py-2 font-medium">Particulars</th>
            <th scope="col" className="py-2 text-right font-medium">Amount</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.key} className="border-b border-border">
              <td className="py-2 tabular-nums text-muted-foreground">{i + 1}</td>
              <td className="py-2">{r.key === "negotiated_price" ? "Property price (agreed)" : r.label}</td>
              <td className="py-2 text-right tabular-nums">{formatInr(r.amount)}</td>
            </tr>
          ))}
          {discount ? (
            <tr className="border-b border-border">
              <td className="py-2 tabular-nums text-muted-foreground">{rows.length + 1}</td>
              <td className="py-2">Discount</td>
              <td className="py-2 text-right tabular-nums">{money(discount.amount, "-")}</td>
            </tr>
          ) : null}
        </tbody>
        <tfoot>
          <tr className="border-b-2 border-foreground">
            <th scope="row" colSpan={2} className="py-2.5 text-left font-semibold">
              Total consideration
            </th>
            <td className="py-2.5 text-right text-base font-semibold tabular-nums">{formatInr(q.total)}</td>
          </tr>
        </tfoot>
      </table>

      <Advances q={q} />

      <div className="grid gap-4 sm:grid-cols-2">
        <TextBlock title="Payment terms">{q.payment_terms}</TextBlock>
        <TextBlock title="Notes">{q.special_instructions}</TextBlock>
      </div>
      <Fine>{q.terms}</Fine>

      <div className="flex justify-end pt-2">
        <div className="w-56">
          <Signature label="Authorised signatory" sub={q.dealer_name ? `For ${q.dealer_name}` : null} />
        </div>
      </div>
    </div>
  );
}

/* ───────────────────────── Buy offer ───────────────────────── */
// Offer vs listed price, then a step-by-step payment schedule, then acceptance.

function Offer({ q }: { q: QuotationDocData }) {
  const { charges, discount, advances, payable } = lines(q);
  const listed = Number(q.property_price || 0);
  const offer = Number(q.negotiated_price || q.property_price || 0);
  const saving = listed > offer ? listed - offer : 0;
  const token = advances.find((a) => a.key === "token_amount");
  const booking = advances.find((a) => a.key === "booking_amount");
  const schedule = [
    token ? { label: "Token amount", when: "On acceptance of this offer", amount: token.amount } : null,
    booking ? { label: "Booking amount", when: "As per the payment terms below", amount: booking.amount } : null,
    {
      label: advances.length ? "Balance" : "Full amount",
      when: "On agreement to sell / registry",
      amount: payable,
    },
  ].filter(Boolean) as { label: string; when: string; amount: number }[];

  return (
    <div className="space-y-5 p-5 sm:p-7">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <Eyebrow>Buy offer{q.recipient_name ? ` from ${q.recipient_name}` : ""}</Eyebrow>
          <p className="mt-1 text-lg font-semibold tracking-tight">{propertyName(q)}</p>
          <p className="text-xs text-muted-foreground">
            {[q.property_code, place(q), ...specs(q)].filter(Boolean).join(" · ")}
          </p>
        </div>
        <Meta q={q} />
      </header>

      <div className="grid gap-px overflow-hidden rounded-lg border border-border bg-border sm:grid-cols-3">
        <div className="bg-card p-4">
          <p className="text-xs text-muted-foreground">Listed price</p>
          <p className="mt-1 text-base tabular-nums text-muted-foreground">{formatInr(listed)}</p>
        </div>
        <div className="bg-card p-4">
          <p className="text-xs text-muted-foreground">Offer price</p>
          <p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums">{formatInr(offer)}</p>
          {saving > 0 ? <p className="text-xs text-success">{formatInr(saving)} below listed price</p> : null}
        </div>
        <div className="bg-card p-4">
          <p className="text-xs text-muted-foreground">All-in total</p>
          <p className="mt-1 text-base font-medium tabular-nums">{formatInr(q.total)}</p>
          <p className="text-xs text-muted-foreground">With charges and taxes</p>
        </div>
      </div>

      <section className="space-y-2">
        <SectionTitle>Payment schedule</SectionTitle>
        <ol className="space-y-0">
          {schedule.map((s, i) => (
            <li key={s.label} className="relative flex gap-3 pb-4 last:pb-0">
              {i < schedule.length - 1 ? (
                <span className="absolute left-[11px] top-6 h-[calc(100%-1.25rem)] w-px bg-border" aria-hidden />
              ) : null}
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full border border-primary bg-brand-soft text-xs font-medium text-brand-soft-foreground">
                {i + 1}
              </span>
              <div className="flex min-w-0 flex-1 items-baseline justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-medium">{s.label}</p>
                  <p className="text-xs text-muted-foreground">{s.when}</p>
                </div>
                <p className="shrink-0 font-medium tabular-nums">{formatInr(s.amount)}</p>
              </div>
            </li>
          ))}
        </ol>
        {q.payment_terms ? <p className="text-xs text-muted-foreground">{q.payment_terms}</p> : null}
      </section>

      {charges.length || discount ? (
        <section className="space-y-1 border-t border-border pt-4">
          <SectionTitle>Included in the all-in total</SectionTitle>
          <div className="divide-y divide-border">
            <Row label="Offer price" value={formatInr(offer)} />
            {charges.map((c) => (
              <Row key={c.key} label={c.label} value={formatInr(c.amount)} />
            ))}
            {discount ? <Row label="Discount" value={money(discount.amount, "-")} /> : null}
            <Row label="All-in total" value={formatInr(q.total)} strong />
          </div>
        </section>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <TextBlock title="Possession">{q.possession_timeline}</TextBlock>
        <TextBlock title="Notes">{q.special_instructions}</TextBlock>
      </div>
      <Fine>{q.terms}</Fine>

      <section className="space-y-3 border-t border-border pt-4">
        <SectionTitle>Acceptance</SectionTitle>
        <div className="flex flex-col gap-6 sm:flex-row">
          <Signature label="Buyer" sub={q.recipient_name} />
          <Signature label="Seller / authorised dealer" sub={q.dealer_name} />
        </div>
      </section>
    </div>
  );
}

/* ───────────────────────── Premium proposal ───────────────────────── */
// The property leads: cover, highlights, possession, a note from the dealer, then one investment figure.

function Proposal({ q }: { q: QuotationDocData }) {
  const { base, charges, discount } = lines(q);
  const sum = (keys: string[]) =>
    charges.filter((c) => (keys as string[]).includes(c.key)).reduce((s, c) => s + c.amount, 0);
  const govt = sum(GOVT);
  const upkeep = sum(UPKEEP);
  const service = sum(["brokerage"]);
  const highlights = [
    { label: "Type", value: q.property_type },
    { label: "Configuration", value: q.bhk != null ? `${Number(q.bhk)} BHK` : null },
    { label: "Area", value: q.area != null ? `${Number(q.area).toLocaleString("en-IN")} ${q.area_unit || "sq ft"}` : null },
    { label: "Possession", value: q.possession_timeline },
  ].filter((h) => h.value);

  return (
    <div>
      <header className="space-y-4 border-b border-border bg-muted px-5 py-7 sm:px-8 sm:py-10">
        <div className="flex items-start justify-between gap-4">
          <Eyebrow>Property proposal{q.recipient_name ? ` for ${q.recipient_name}` : ""}</Eyebrow>
          <p className="font-mono text-xs text-muted-foreground">{q.quotation_number}</p>
        </div>
        <div>
          <p className="text-2xl font-semibold leading-tight tracking-tight sm:text-3xl">{propertyName(q)}</p>
          {place(q) ? <p className="mt-1 text-muted-foreground">{place(q)}</p> : null}
        </div>
        {highlights.length ? (
          <dl className="grid grid-cols-2 gap-4 pt-2 sm:grid-cols-4">
            {highlights.map((h) => (
              <div key={h.label}>
                <dt className="text-xs text-muted-foreground">{h.label}</dt>
                <dd className="mt-0.5 font-medium">{h.value}</dd>
              </div>
            ))}
          </dl>
        ) : null}
      </header>

      <div className="space-y-6 px-5 py-6 sm:px-8">
        {q.special_instructions ? (
          <blockquote className="border-l-2 border-primary pl-4 leading-relaxed">
            <p className="whitespace-pre-line">{q.special_instructions}</p>
            {q.dealer_name ? <footer className="mt-2 text-xs text-muted-foreground">— {q.dealer_name}</footer> : null}
          </blockquote>
        ) : null}

        <section className="space-y-3">
          <SectionTitle>Investment summary</SectionTitle>
          <p className="text-3xl font-semibold tracking-tight tabular-nums">{formatInr(q.total)}</p>
          <div className="divide-y divide-border border-y border-border">
            {base ? <Row label="Property price" value={formatInr(base.amount)} /> : null}
            {govt ? <Row label="Registration, stamp duty, legal and taxes" value={formatInr(govt)} /> : null}
            {upkeep ? <Row label="Parking, maintenance and other charges" value={formatInr(upkeep)} /> : null}
            {service ? <Row label="Brokerage" value={formatInr(service)} /> : null}
            {discount ? <Row label="Discount" value={money(discount.amount, "-")} /> : null}
          </div>
        </section>

        <Advances q={q} />
        <TextBlock title="Payment plan">{q.payment_terms}</TextBlock>
        <Fine>{q.terms}</Fine>

        <footer className="flex flex-wrap items-end justify-between gap-3 border-t border-border pt-4">
          <Dealer q={q} />
          <p className="text-xs text-muted-foreground">
            Valid till {q.validity_date ? formatDate(q.validity_date) : "—"}
          </p>
        </footer>
      </div>
    </div>
  );
}

/* ───────────────────────── Site visit invite ───────────────────────── */
// Invitation first, property at a glance, then a light price summary.

function Visit({ q }: { q: QuotationDocData }) {
  const { base, charges, discount } = lines(q);
  return (
    <div className="space-y-5 p-5 sm:p-7">
      <header className="space-y-1">
        <Eyebrow>{q.recipient_name ? `For ${q.recipient_name}` : "Site visit"}</Eyebrow>
        <p className="text-xl font-semibold tracking-tight">Come and see {propertyName(q)}</p>
        <p className="text-muted-foreground">{[place(q), ...specs(q)].filter(Boolean).join(" · ")}</p>
      </header>

      <div className="rounded-lg border border-primary bg-brand-soft px-4 py-3">
        <p className="font-medium text-foreground">Book a site visit</p>
        <p className="mt-0.5 text-sm text-muted-foreground">
          Reply on WhatsApp with a day and time that suits you
          {q.dealer_phone ? `, or call ${q.dealer_phone}` : ""}. Visit slots depend on owner and society availability.
        </p>
      </div>

      <section className="space-y-1">
        <SectionTitle>Price at a glance</SectionTitle>
        <div className="divide-y divide-border">
          {base ? <Row label="Property price" value={formatInr(base.amount)} /> : null}
          {charges.length ? (
            <Row label="Charges and taxes" value={formatInr(charges.reduce((s, c) => s + c.amount, 0))} />
          ) : null}
          {discount ? <Row label="Discount" value={money(discount.amount, "-")} /> : null}
          <Row label="All-in price" value={formatInr(q.total)} strong />
        </div>
      </section>

      <TextBlock title="Notes">{q.special_instructions}</TextBlock>
      <Fine>{q.terms}</Fine>

      <footer className="flex flex-wrap items-end justify-between gap-3 border-t border-border pt-4">
        <Dealer q={q} />
        <p className="text-xs text-muted-foreground">
          {q.quotation_number} · valid till {q.validity_date ? formatDate(q.validity_date) : "—"}
        </p>
      </footer>
    </div>
  );
}

/* ───────────────────────── Quick estimate ───────────────────────── */
// One number, a three-line breakdown, a clear "non-binding" note.

function Estimate({ q }: { q: QuotationDocData }) {
  const { base, charges, discount } = lines(q);
  return (
    <div className="space-y-5 p-5 sm:p-7">
      <header className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <Eyebrow>Price estimate</Eyebrow>
          <p className="mt-1 font-medium">{propertyName(q)}</p>
          <p className="text-xs text-muted-foreground">{[q.property_code, place(q)].filter(Boolean).join(" · ")}</p>
        </div>
        <p className="font-mono text-xs text-muted-foreground">{q.quotation_number}</p>
      </header>

      <div>
        <p className="text-xs text-muted-foreground">Estimated total</p>
        <p className="text-3xl font-semibold tracking-tight tabular-nums">{formatInr(q.total)}</p>
      </div>

      <div className="divide-y divide-border border-y border-border">
        {base ? <Row label="Property price" value={formatInr(base.amount)} /> : null}
        {charges.map((c) => (
          <Row key={c.key} label={c.label} value={formatInr(c.amount)} />
        ))}
        {discount ? <Row label="Discount" value={money(discount.amount, "-")} /> : null}
      </div>

      {q.terms ? <p className="rounded-lg bg-muted px-4 py-3 text-xs leading-relaxed text-muted-foreground">{q.terms}</p> : null}

      <footer className="flex flex-wrap items-end justify-between gap-3">
        <Dealer q={q} />
        <p className="text-xs text-muted-foreground">
          Valid till {q.validity_date ? formatDate(q.validity_date) : "—"}
        </p>
      </footer>
    </div>
  );
}
