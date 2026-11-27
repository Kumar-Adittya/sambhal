"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { calcQuotationTotal, formatInr } from "@/lib/utils";

type Option = { id: string; label: string; price?: number };

export function QuotationForm({
  mode,
  initial,
  leads,
  listings,
  templates,
}: {
  mode: "create" | "edit";
  initial?: Record<string, unknown>;
  leads: Option[];
  listings: Option[];
  templates: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [values, setValues] = useState({
    property_price: Number(initial?.property_price || 0),
    negotiated_price: Number(initial?.negotiated_price || initial?.property_price || 0),
    brokerage: Number(initial?.brokerage || 0),
    registration_charges: Number(initial?.registration_charges || 0),
    maintenance: Number(initial?.maintenance || 0),
    additional_charges: Number(initial?.additional_charges || 0),
    discount: Number(initial?.discount || 0),
    taxes: Number(initial?.taxes || 0),
  });

  const total = useMemo(() => calcQuotationTotal(values), [values]);

  return (
    <form
      className="grid gap-4 md:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        const payload = {
          ...values,
          lead_id: String(fd.get("lead_id") || "") || null,
          listing_id: String(fd.get("listing_id") || "") || null,
          template_id: String(fd.get("template_id") || "professional"),
          status: String(fd.get("status") || "draft"),
          validity_date: String(fd.get("validity_date") || "") || null,
          payment_terms: String(fd.get("payment_terms") || "") || null,
          id: initial?.id,
        };
        start(async () => {
          const res = await fetch("/api/quotations", {
            method: mode === "create" ? "POST" : "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          });
          const data = await res.json();
          if (res.ok) {
            router.push(`/portal/quotations/${data.quotation.id}`);
            router.refresh();
          }
        });
      }}
    >
      <div>
        <Label htmlFor="lead_id">Lead</Label>
        <select id="lead_id" name="lead_id" defaultValue={String(initial?.lead_id || "")} className="mt-1 flex h-10 w-full rounded-md border border-[var(--line)] px-3 text-sm">
          <option value="">—</option>
          {leads.map((l) => (
            <option key={l.id} value={l.id}>{l.label}</option>
          ))}
        </select>
      </div>
      <div>
        <Label htmlFor="listing_id">Listing</Label>
        <select
          id="listing_id"
          name="listing_id"
          defaultValue={String(initial?.listing_id || "")}
          className="mt-1 flex h-10 w-full rounded-md border border-[var(--line)] px-3 text-sm"
          onChange={(e) => {
            const listing = listings.find((l) => l.id === e.target.value);
            if (listing?.price != null) {
              setValues((v) => ({
                ...v,
                property_price: listing.price!,
                negotiated_price: listing.price!,
              }));
            }
          }}
        >
          <option value="">—</option>
          {listings.map((l) => (
            <option key={l.id} value={l.id}>{l.label}</option>
          ))}
        </select>
      </div>
      <div>
        <Label htmlFor="template_id">Template</Label>
        <select id="template_id" name="template_id" defaultValue={String(initial?.template_id || "professional")} className="mt-1 flex h-10 w-full rounded-md border border-[var(--line)] px-3 text-sm">
          {templates.map((t) => (
            <option key={t.id} value={t.id}>{t.name}</option>
          ))}
        </select>
      </div>
      <div>
        <Label htmlFor="status">Status</Label>
        <select id="status" name="status" defaultValue={String(initial?.status || "draft")} className="mt-1 flex h-10 w-full rounded-md border border-[var(--line)] px-3 text-sm">
          {["draft", "sent", "viewed", "accepted", "rejected", "expired", "revised"].map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
      </div>

      {(
        [
          ["property_price", "Property price"],
          ["negotiated_price", "Negotiated price"],
          ["brokerage", "Brokerage"],
          ["registration_charges", "Registration"],
          ["maintenance", "Maintenance"],
          ["additional_charges", "Additional"],
          ["taxes", "Taxes"],
          ["discount", "Discount"],
        ] as const
      ).map(([key, label]) => (
        <div key={key}>
          <Label htmlFor={key}>{label}</Label>
          <Input
            id={key}
            type="number"
            value={values[key]}
            onChange={(e) => setValues((v) => ({ ...v, [key]: Number(e.target.value || 0) }))}
          />
        </div>
      ))}

      <div>
        <Label htmlFor="validity_date">Validity date</Label>
        <Input id="validity_date" name="validity_date" type="date" defaultValue={String(initial?.validity_date || "").slice(0, 10)} />
      </div>
      <div>
        <Label htmlFor="payment_terms">Payment terms</Label>
        <Input id="payment_terms" name="payment_terms" defaultValue={String(initial?.payment_terms || "")} />
      </div>

      <div className="md:col-span-2 rounded-lg bg-[var(--brand-soft)] p-4">
        <p className="text-sm text-[var(--muted)]">Calculated total</p>
        <p className="font-display text-2xl text-[var(--brand)]">{formatInr(total)}</p>
      </div>

      <div className="md:col-span-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : mode === "create" ? "Create quotation" : "Save quotation"}
        </Button>
      </div>
    </form>
  );
}
