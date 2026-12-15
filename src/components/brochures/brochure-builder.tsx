"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  Copy,
  ExternalLink,
  ImageOff,
  Loader2,
  Monitor,
  Plus,
  RotateCcw,
  Send,
  Smartphone,
  Star,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { selectClass } from "@/components/leads/field";
import { cn, formatInr, isFictionalPhone, whatsappLink } from "@/lib/utils";
import { inrCompact } from "@/lib/ui-format";
import { availabilityLabel, INTENT_LABEL, listingPrice } from "@/components/properties/listing-format";
import { BrochureDocument } from "./brochure-document";
import {
  AREA_UNITS,
  ASSET_TYPES,
  buildView,
  changedFromProperty,
  collectIssues,
  CTA_OPTIONS,
  diffDetails,
  FACING,
  fieldApplies,
  fieldDef,
  fieldError,
  FITOUT,
  FURNISHING,
  GOVT_OPTIONS,
  GST_OPTIONS,
  kindOf,
  MAINTENANCE_BASIS,
  mergeDetails,
  POSSESSION_OPTIONS,
  POWER_BACKUP,
  prefillFromListing,
  PRICE_BASIS,
  purposeLabel,
  purposeOf,
  standardTerms,
  SUITABLE_USES,
  TENANT_PREF,
  type BrochureDealer,
  type BrochureDetails,
  type BrochureListing,
  type BrochureValues,
  type StepKey,
} from "./brochure-model";

const STEPS: { key: StepKey; label: string }[] = [
  { key: "property", label: "Property & location" },
  { key: "details", label: "Features & price" },
  { key: "photos", label: "Photos & highlights" },
  { key: "contact", label: "Contact & terms" },
  { key: "review", label: "Review & share" },
];

type Saved = { id: string; token: string };

export function BrochureBuilder({
  mode,
  listings,
  dealer,
  accent,
  slug,
  websitePublished,
  initial,
}: {
  mode: "create" | "edit";
  listings: BrochureListing[];
  dealer: BrochureDealer;
  accent: string | null;
  slug: string;
  websitePublished: boolean;
  initial?: { id: string; token: string; listingId: string; details: BrochureDetails | null; dated?: string };
}) {
  const router = useRouter();
  const topRef = useRef<HTMLDivElement>(null);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [showErrors, setShowErrors] = useState(false);
  const [step, setStep] = useState<StepKey>(mode === "edit" ? "review" : "property");
  const [listingId, setListingId] = useState(initial?.listingId || "");
  const [saved, setSaved] = useState<Saved | null>(null);

  const listing = listings.find((l) => l.id === listingId) || null;
  const base = useMemo(() => (listing ? prefillFromListing(listing, dealer) : null), [listing, dealer]);
  const [values, setValues] = useState<BrochureValues | null>(() => {
    const l = listings.find((x) => x.id === initial?.listingId);
    return l ? mergeDetails(prefillFromListing(l, dealer), initial?.details) : null;
  });

  const kind = listing ? kindOf(listing.category, listing.property_type) : "residential";
  const purpose = listing ? purposeOf(listing.listing_type) : "sale";
  const stepIndex = STEPS.findIndex((s) => s.key === step);
  const issues = values ? collectIssues(values, kind, purpose) : [];
  const blocking = issues.filter((i) => i.blocking);

  function pickListing(id: string) {
    setListingId(id);
    const l = listings.find((x) => x.id === id);
    setValues(l ? prefillFromListing(l, dealer) : null);
    setShowErrors(false);
  }

  function set<K extends keyof BrochureValues>(key: K, v: BrochureValues[K]) {
    setValues((prev) => (prev ? { ...prev, [key]: v } : prev));
  }

  function go(next: StepKey) {
    setStep(next);
    setError(null);
    requestAnimationFrame(() => topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }

  function next() {
    if (!listing) {
      setShowErrors(true);
      return;
    }
    const stepBlocking = blocking.filter((i) => i.step === step);
    if (stepBlocking.length) {
      setShowErrors(true);
      return;
    }
    setShowErrors(false);
    go(STEPS[Math.min(stepIndex + 1, STEPS.length - 1)].key);
  }

  function save(share?: boolean) {
    if (!listing || !values || !base) return;
    if (blocking.length) {
      setShowErrors(true);
      go(blocking[0].step);
      return;
    }
    setError(null);
    const details = diffDetails(values, base);
    start(async () => {
      const res = await fetch(mode === "edit" && initial ? `/api/brochures/${initial.id}` : "/api/brochures", {
        method: mode === "edit" ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(mode === "edit" ? { details } : { listing_id: listing.id, details }),
      });
      const data = (await res.json().catch(() => ({}))) as { brochure?: { id: string; public_token: string }; error?: string };
      if (!res.ok || !data.brochure) {
        setError(data.error ? `Couldn't save: ${data.error}` : "Couldn't save the brochure. Try again.");
        return;
      }
      const s = { id: data.brochure.id, token: data.brochure.public_token };
      setSaved(s);
      router.refresh();
      if (share) window.open(shareHref(s.token, values.title), "_blank", "noopener");
    });
  }

  const publicPath = (token: string) => `/site/${slug}/brochure/${token}`;
  const publicUrl = (token: string) =>
    typeof window === "undefined" ? publicPath(token) : `${window.location.origin}${publicPath(token)}`;
  const shareHref = (token: string, title: string) =>
    `https://wa.me/?text=${encodeURIComponent(`${title}\n${publicUrl(token)}`)}`;

  if (saved && values) {
    return (
      <SavedPanel
        url={publicUrl(saved.token)}
        path={publicPath(saved.token)}
        shareHref={shareHref(saved.token, values.title)}
        websitePublished={websitePublished}
        edited={mode === "edit"}
        onKeepEditing={() => setSaved(null)}
      />
    );
  }

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (step === "review") save();
        else next();
      }}
    >
      <div ref={topRef} className="scroll-mt-20 space-y-5">
        <Stepper step={step} onStep={(s) => (listing ? go(s) : setShowErrors(true))} />

        <div className={cn("grid gap-5", step !== "review" && "lg:grid-cols-[minmax(0,1fr)_300px]")}>
          <div className="min-w-0 overflow-hidden rounded-xl border border-border bg-card">
            <div className="space-y-6 p-5 sm:p-6">
              {step === "property" ? (
                <PropertyStep
                  listings={listings}
                  listing={listing}
                  listingId={listingId}
                  onPick={pickListing}
                  values={values}
                  base={base}
                  set={set}
                  showErrors={showErrors}
                  kind={kind}
                  purpose={purpose}
                  locked={mode === "edit"}
                />
              ) : null}
              {step === "details" && values && base ? (
                <DetailsStep values={values} base={base} set={set} showErrors={showErrors} kind={kind} purpose={purpose} />
              ) : null}
              {step === "photos" && values && base ? (
                <PhotosStep values={values} base={base} set={set} kind={kind} listingId={listingId} />
              ) : null}
              {step === "contact" && values && base ? (
                <ContactStep values={values} base={base} set={set} showErrors={showErrors} kind={kind} dealer={dealer} />
              ) : null}
              {step === "review" && values && listing ? (
                <ReviewStep
                  values={values}
                  set={set}
                  listing={listing}
                  dealer={dealer}
                  accent={accent}
                  issues={issues}
                  onFix={go}
                  dated={initial?.dated}
                  websitePublished={websitePublished}
                />
              ) : null}
            </div>

            {error ? (
              <p className="mx-5 mb-4 rounded-md bg-destructive-soft px-3 py-2 text-sm text-destructive sm:mx-6" role="alert">
                {error}
              </p>
            ) : null}
            {showErrors && step !== "review" && (blocking.some((i) => i.step === step) || !listing) ? (
              <p className="mx-5 mb-4 rounded-md bg-destructive-soft px-3 py-2 text-sm text-destructive sm:mx-6" role="alert">
                {!listing ? "Pick a property to continue." : "Fill in the fields marked in red to continue."}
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
                    <Link href="/portal/brochures">Cancel</Link>
                  </Button>
                )}
                {step === "review" ? (
                  <>
                    <Button type="button" variant="outline" disabled={pending} onClick={() => save()}>
                      {pending ? <Loader2 className="animate-spin" /> : null}
                      {mode === "edit" ? "Save changes" : "Save brochure"}
                    </Button>
                    <Button type="button" disabled={pending} onClick={() => save(true)}>
                      <Send /> Save &amp; share on WhatsApp
                    </Button>
                  </>
                ) : (
                  <>
                    {mode === "edit" ? (
                      <Button type="button" variant="outline" disabled={pending} onClick={() => save()}>
                        {pending ? <Loader2 className="animate-spin" /> : null}
                        Save changes
                      </Button>
                    ) : null}
                    <Button type="button" onClick={next}>
                      {step === "contact" ? "Review" : "Continue"} <ArrowRight />
                    </Button>
                  </>
                )}
              </div>
            </div>
          </div>

          {step !== "review" ? (
            <aside className="hidden lg:block">
              <div className="sticky top-20 space-y-3">
                <SummaryCard listing={listing} values={values} kind={kind} purpose={purpose} />
                {values ? <IssuesCard issues={issues} onFix={go} compact /> : null}
              </div>
            </aside>
          ) : null}
        </div>
      </div>
    </form>
  );
}

/* ───────────────────────── step 1: property & location ───────────────────────── */

type StepProps = {
  values: BrochureValues;
  base: BrochureValues;
  set: <K extends keyof BrochureValues>(key: K, v: BrochureValues[K]) => void;
  showErrors?: boolean;
  kind: "residential" | "commercial";
  purpose?: "sale" | "rent";
};

function PropertyStep({
  listings,
  listing,
  listingId,
  onPick,
  values,
  base,
  set,
  showErrors,
  kind,
  purpose,
  locked,
}: Omit<StepProps, "values" | "base"> & {
  listings: BrochureListing[];
  listing: BrochureListing | null;
  listingId: string;
  onPick: (id: string) => void;
  values: BrochureValues | null;
  base: BrochureValues | null;
  locked: boolean;
}) {
  const [q, setQ] = useState("");
  const shown = listings.filter((l) =>
    `${l.property_code} ${l.title} ${l.locality} ${l.city}`.toLowerCase().includes(q.trim().toLowerCase()),
  );
  return (
    <>
      <StepIntro title="Which property is this brochure for?">
        Details fill in from the property. Anything you change here stays on this brochure only.
      </StepIntro>

      {locked && listing ? (
        <ListingCard l={listing} />
      ) : (
        <div className="space-y-2">
          <Input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search by code, name or locality"
            aria-label="Search properties"
          />
          <div role="radiogroup" aria-label="Property" className="max-h-80 space-y-1 overflow-y-auto rounded-lg border border-border p-1">
            {shown.length === 0 ? (
              <p className="px-3 py-6 text-center text-sm text-muted-foreground">
                No matching property. <Link href="/portal/properties" className="font-medium text-primary underline-offset-2 hover:underline">Add one in Properties</Link>
              </p>
            ) : (
              shown.map((l) => {
                const on = l.id === listingId;
                return (
                  <button
                    key={l.id}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => onPick(l.id)}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-md px-2 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      on ? "bg-brand-soft" : "hover:bg-muted",
                    )}
                  >
                    <Thumb src={l.images?.[0]} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-foreground">{l.title}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {[l.property_code, INTENT_LABEL[l.listing_type] || l.listing_type, l.property_type, l.locality].filter(Boolean).join(" · ")}
                      </span>
                    </span>
                    <span className="shrink-0 text-sm font-medium tabular-nums text-foreground">{listingPrice(l.price, l.listing_type)}</span>
                    <span
                      className={cn("grid h-4 w-4 shrink-0 place-items-center rounded-full border", on ? "border-primary bg-primary text-primary-foreground" : "border-border")}
                      aria-hidden
                    >
                      {on ? <Check className="h-3 w-3" /> : null}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}

      {listing && values && base ? (
        <>
          <dl className="grid grid-cols-2 gap-3 rounded-lg bg-muted px-4 py-3 text-sm sm:grid-cols-4">
            {[
              ["Type", kind === "commercial" ? `Commercial · ${listing.property_type}` : listing.property_type],
              ["Listed", purposeLabel(kind, purpose || "sale", listing.listing_type)],
              ["Status", availabilityLabel(listing.availability)],
              ["Reference", listing.property_code],
            ].map(([k, v]) => (
              <div key={k}>
                <dt className="text-xs text-muted-foreground">{k}</dt>
                <dd className="font-medium text-foreground">{v}</dd>
              </div>
            ))}
            <p className="col-span-full text-xs text-muted-foreground">
              These decide which fields you see. To change them,{" "}
              <Link href={`/portal/properties/${listing.id}/edit`} className="font-medium text-primary underline-offset-2 hover:underline">
                edit the property
              </Link>
              .
            </p>
          </dl>

          <Group title="Title">
            <TextField k="title" values={values} base={base} set={set} showErrors={showErrors} kind={kind} />
            <TextField k="tagline" values={values} base={base} set={set} showErrors={showErrors} kind={kind} placeholder="e.g. Corner unit with a park view, 10 minutes from the expressway" />
          </Group>

          <Group title="Location">
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField k="address" values={values} base={base} set={set} showErrors={showErrors} kind={kind} className="sm:col-span-2" />
              <TextField k="locality" values={values} base={base} set={set} showErrors={showErrors} kind={kind} />
              <TextField k="city" values={values} base={base} set={set} showErrors={showErrors} kind={kind} />
              <TextField k="state" values={values} base={base} set={set} showErrors={showErrors} kind={kind} />
              <TextField k="pincode" values={values} base={base} set={set} showErrors={showErrors} kind={kind} inputMode="numeric" maxLength={6} />
              <TextField k="map_url" values={values} base={base} set={set} showErrors={showErrors} kind={kind} className="sm:col-span-2" inputMode="url" placeholder="https://maps.app.goo.gl/…" />
              <TextField k="landmark" values={values} base={base} set={set} showErrors={showErrors} kind={kind} className="sm:col-span-2" />
            </div>
          </Group>
        </>
      ) : null}
    </>
  );
}

/* ───────────────────────── step 2: features & price ───────────────────────── */

function DetailsStep({ values, base, set, showErrors, kind, purpose = "sale" }: StepProps) {
  const p = { values, base, set, showErrors, kind };
  const unit = AREA_UNITS.find((u) => u.value === values.area_unit)?.label || "sq ft";
  const price = Number(values.price);
  return (
    <>
      <StepIntro title={kind === "commercial" ? "The space and its terms" : "The home and its price"}>
        Only fields that fit a {kind} property {purpose === "rent" ? "for rent" : "for sale"} are shown. Leave a field empty and it won&apos;t appear on the brochure.
      </StepIntro>

      <Group title={purpose === "rent" ? "Rent" : "Price"}>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            {...p}
            k="price"
            label={purpose === "rent" ? "Rent" : "Price"}
            inputMode="numeric"
            prefix="₹"
            help={price > 0 ? `${formatInr(price)}${price >= 1e5 ? ` · ${inrCompact(price)}` : ""}` : undefined}
          />
          <SelectField {...p} k="price_basis" options={PRICE_BASIS[purpose].map((b) => ({ value: b.value, label: b.label }))} hideOptional />
          <SelectField {...p} k="negotiable" options={[{ value: "yes", label: "Yes, negotiable" }, { value: "no", label: "No, fixed" }]} hideOptional />
          <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-2">
            <TextField {...p} k="maintenance" inputMode="numeric" prefix="₹" disabled={values.maintenance_basis === "included"} />
            <SelectField {...p} k="maintenance_basis" label="Charged" options={MAINTENANCE_BASIS.filter((m) => purpose === "rent" || m.value !== "included")} hideOptional />
          </div>
          {purpose === "rent" ? (
            <>
              <TextField {...p} k="deposit" inputMode="numeric" prefix="₹" />
              {kind === "commercial" ? <TextField {...p} k="lock_in" inputMode="numeric" suffix="months" /> : null}
              <TextField {...p} k="escalation" inputMode="decimal" suffix="% / year" />
              {kind === "residential" ? <SelectField {...p} k="tenant_pref" options={[{ value: "", label: "Not set" }, ...TENANT_PREF.map((t) => ({ value: t, label: t }))]} /> : null}
            </>
          ) : (
            <SelectField {...p} k="govt_charges" options={GOVT_OPTIONS} />
          )}
          <SelectField {...p} k="gst" options={GST_OPTIONS} />
          <TextField {...p} k="brokerage" />
        </div>
        <ChargesEditor values={values} set={set} />
      </Group>

      <Group title="Possession">
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField {...p} k="possession" label={purpose === "rent" ? "Availability" : "Possession"} options={POSSESSION_OPTIONS} />
          {values.possession === "under_construction" || values.possession === "available_from" ? (
            <TextField
              {...p}
              k="possession_date"
              label={values.possession === "available_from" ? "Available from" : "Expected possession"}
              type="month"
            />
          ) : null}
        </div>
      </Group>

      {kind === "residential" ? (
        <>
          <Group title="Configuration">
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
              <TextField {...p} k="bhk" inputMode="decimal" />
              <TextField {...p} k="bathrooms" inputMode="numeric" />
              <TextField {...p} k="balconies" inputMode="numeric" />
            </div>
          </Group>
          <AreaGroup {...p} unit={unit} kind={kind} />
          <Group title="Home details">
            <div className="grid gap-4 sm:grid-cols-2">
              <SelectField {...p} k="furnishing" options={[{ value: "", label: "Not set" }, ...withCurrent(FURNISHING, values.furnishing)]} />
              <SelectField {...p} k="facing" options={[{ value: "", label: "Not set" }, ...FACING.map((f) => ({ value: f, label: f }))]} />
              <TextField {...p} k="floor_no" placeholder="e.g. 14 or G" />
              <TextField {...p} k="total_floors" inputMode="numeric" />
              <TextField {...p} k="parking" />
              <TextField {...p} k="age" />
              <TextField {...p} k="view" />
              <TextField {...p} k="society" />
              <TextField {...p} k="tower" placeholder="e.g. Tower A" />
            </div>
          </Group>
        </>
      ) : (
        <>
          <Group title="Use">
            <div className="grid gap-4 sm:grid-cols-2">
              <SelectField {...p} k="asset_type" options={[{ value: "", label: "Pick one" }, ...withCurrent(ASSET_TYPES, values.asset_type)]} />
              <SelectField {...p} k="fitout" options={[{ value: "", label: "Not set" }, ...withCurrent(FITOUT, values.fitout)]} />
              <TextField {...p} k="zoning" className="sm:col-span-2" />
            </div>
            <ChipPicker
              label="Suitable for"
              help="Pick the uses this space works for. Buyers scan this first."
              options={SUITABLE_USES}
              value={values.suitable_uses}
              onChange={(v) => set("suitable_uses", v)}
            />
          </Group>
          <AreaGroup {...p} unit={unit} kind={kind} />
          <Group title="Space and services">
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField {...p} k="floor_no" placeholder="e.g. 3 or G" />
              <TextField {...p} k="total_floors" inputMode="numeric" />
              <TextField {...p} k="bathrooms" inputMode="numeric" />
              <TextField {...p} k="frontage" inputMode="decimal" suffix="ft" />
              <TextField {...p} k="ceiling_height" inputMode="decimal" suffix="ft" />
              <TextField {...p} k="power_load" inputMode="decimal" suffix="kVA" />
              <SelectField {...p} k="power_backup" options={[{ value: "", label: "Not set" }, ...POWER_BACKUP.map((x) => ({ value: x, label: x }))]} />
              <TextField {...p} k="parking" />
              <TextField {...p} k="access" className="sm:col-span-2" />
              <TextField {...p} k="society" label="Building / project" />
              <TextField {...p} k="tower" label="Tower / block" />
              <TextField {...p} k="age" />
            </div>
          </Group>
        </>
      )}
    </>
  );
}

function AreaGroup({ values, base, set, showErrors, kind, unit }: StepProps & { unit: string }) {
  const p = { values, base, set, showErrors, kind };
  return (
    <Group title="Area" note="Add at least one. Carpet area is what buyers compare.">
      <div className="grid gap-4 sm:grid-cols-4">
        <TextField {...p} k="carpet_area" label={kind === "commercial" ? "Carpet / usable" : "Carpet area"} inputMode="decimal" suffix={unit} />
        <TextField {...p} k="builtup_area" label="Built-up" inputMode="decimal" suffix={unit} />
        <TextField {...p} k="super_area" label={kind === "commercial" ? "Super / chargeable" : "Super built-up"} inputMode="decimal" suffix={unit} />
        <SelectField {...p} k="area_unit" label="Unit" options={AREA_UNITS} hideOptional />
      </div>
    </Group>
  );
}

function ChargesEditor({ values, set }: Pick<StepProps, "values" | "set">) {
  const rows = values.charges;
  const update = (i: number, patch: Partial<{ label: string; amount: string }>) =>
    set("charges", rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  return (
    <div className="space-y-2">
      <p className="text-sm font-medium text-foreground">
        Other charges <span className="text-xs font-normal text-muted-foreground">optional</span>
      </p>
      {rows.length === 0 ? (
        <p className="text-xs text-muted-foreground">e.g. Preferred location charge, club membership, power backup per kVA.</p>
      ) : null}
      {rows.map((r, i) => (
        <div key={i} className="flex gap-2">
          <Input aria-label={`Charge ${i + 1} name`} placeholder="What it is" value={r.label} onChange={(e) => update(i, { label: e.target.value })} />
          <Input aria-label={`Charge ${i + 1} amount`} placeholder="₹ or note" value={r.amount} onChange={(e) => update(i, { amount: e.target.value })} className="max-w-[160px]" />
          <Button type="button" variant="ghost" size="icon" aria-label="Remove charge" onClick={() => set("charges", rows.filter((_, j) => j !== i))}>
            <X />
          </Button>
        </div>
      ))}
      {rows.length < 8 ? (
        <Button type="button" variant="outline" size="sm" onClick={() => set("charges", [...rows, { label: "", amount: "" }])}>
          <Plus /> Add a charge
        </Button>
      ) : null}
    </div>
  );
}

/* ───────────────────────── step 3: photos & highlights ───────────────────────── */

function PhotosStep({ values, base, set, kind, listingId }: StepProps & { listingId: string }) {
  const all = [...values.photos.map((p) => p.url), ...base.photos.map((p) => p.url)].filter((u, i, a) => a.indexOf(u) === i);
  const chosen = values.photos;
  const isOn = (url: string) => chosen.some((p) => p.url === url);
  const toggle = (url: string) =>
    set("photos", isOn(url) ? chosen.filter((p) => p.url !== url) : [...chosen, { url, caption: "" }]);
  const move = (i: number, d: -1 | 1) => {
    const next = [...chosen];
    const j = i + d;
    if (j < 0 || j >= next.length) return;
    [next[i], next[j]] = [next[j], next[i]];
    set("photos", next);
  };
  const caption = (i: number, c: string) => set("photos", chosen.map((p, j) => (j === i ? { ...p, caption: c } : p)));
  const [newAmenity, setNewAmenity] = useState("");

  return (
    <>
      <StepIntro title="Photos and what makes it stand out">
        The first photo is the cover. Highlights are your words, so keep them factual: things a buyer can check on a visit.
      </StepIntro>

      <Group title="Photos" note="Choose up to 7. Add a short caption so buyers know what they're looking at.">
        {all.length === 0 ? (
          <div className="flex items-start gap-3 rounded-lg bg-warning-soft px-4 py-3 text-sm">
            <ImageOff className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden />
            <p className="text-foreground">
              This property has no photos yet. Brochures without photos get far fewer replies.{" "}
              <Link href={`/portal/properties/${listingId}/edit`} className="font-medium text-primary underline-offset-2 hover:underline">
                Add photos to the property
              </Link>
              , then come back.
            </p>
          </div>
        ) : (
          <ul className="space-y-2">
            {chosen.map((p, i) => (
              <li key={p.url} className="flex flex-wrap items-center gap-3 rounded-lg border border-border p-2 sm:flex-nowrap">
                <Thumb src={p.url} large />
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-2">
                    {i === 0 ? <Badge tone="brand"><Star className="h-3 w-3" aria-hidden /> Cover</Badge> : <span className="text-xs text-muted-foreground">Photo {i + 1}</span>}
                  </div>
                  <Input
                    aria-label={`Caption for photo ${i + 1}`}
                    placeholder={kind === "commercial" ? "e.g. Open workspace, east side" : "e.g. Living room with balcony"}
                    value={p.caption}
                    maxLength={80}
                    onChange={(e) => caption(i, e.target.value)}
                  />
                </div>
                <div className="flex shrink-0 gap-1">
                  {i > 0 ? (
                    <Button type="button" variant="ghost" size="sm" onClick={() => set("photos", [chosen[i], ...chosen.filter((_, j) => j !== i)])}>
                      Make cover
                    </Button>
                  ) : null}
                  <Button type="button" variant="ghost" size="icon" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}>
                    <ArrowUp />
                  </Button>
                  <Button type="button" variant="ghost" size="icon" aria-label="Move down" disabled={i === chosen.length - 1} onClick={() => move(i, 1)}>
                    <ArrowDown />
                  </Button>
                  <Button type="button" variant="ghost" size="icon" aria-label="Leave out of brochure" onClick={() => toggle(p.url)}>
                    <X />
                  </Button>
                </div>
              </li>
            ))}
            {all.filter((u) => !isOn(u)).length ? (
              <li className="space-y-2 pt-2">
                <p className="text-xs text-muted-foreground">Left out. Tap to add back.</p>
                <div className="flex flex-wrap gap-2">
                  {all
                    .filter((u) => !isOn(u))
                    .map((u) => (
                      <button
                        key={u}
                        type="button"
                        onClick={() => toggle(u)}
                        disabled={chosen.length >= 7}
                        className="rounded-md opacity-70 transition-opacity hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed"
                        aria-label="Add photo back"
                      >
                        <Thumb src={u} large />
                      </button>
                    ))}
                </div>
              </li>
            ) : null}
          </ul>
        )}
      </Group>

      <Group title="Key highlights" note="Up to 6 short lines. Avoid claims you can't show on a visit.">
        <ListEditor
          items={values.highlights}
          onChange={(v) => set("highlights", v)}
          max={6}
          placeholder={kind === "commercial" ? "e.g. 400 m from Sector 55-56 metro" : "e.g. Three sides open, lots of daylight"}
          addLabel="Add a highlight"
        />
      </Group>

      <Group title="Overview">
        <FieldShell k="overview" values={values} base={base} set={set} kind={kind}>
          <Textarea id="overview" rows={4} value={values.overview} onChange={(v) => set("overview", v)} />
        </FieldShell>
      </Group>

      <Group title={kind === "commercial" ? "Building facilities" : "Amenities"} note="From the property. Untick anything that isn't actually there.">
        <ChipPicker
          label={kind === "commercial" ? "Facilities" : "Amenities"}
          options={[...base.amenities, ...values.amenities].filter((a, i, arr) => arr.indexOf(a) === i)}
          value={values.amenities}
          onChange={(v) => set("amenities", v)}
          hideLabel
        />
        <div className="flex gap-2">
          <Input
            aria-label="Add an amenity"
            placeholder={kind === "commercial" ? "e.g. Goods lift" : "e.g. Kids' play area"}
            value={newAmenity}
            onChange={(e) => setNewAmenity(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                const t = newAmenity.trim();
                if (t && !values.amenities.includes(t)) set("amenities", [...values.amenities, t]);
                setNewAmenity("");
              }
            }}
          />
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              const t = newAmenity.trim();
              if (t && !values.amenities.includes(t)) set("amenities", [...values.amenities, t]);
              setNewAmenity("");
            }}
          >
            <Plus /> Add
          </Button>
        </div>
      </Group>
    </>
  );
}

/* ───────────────────────── step 4: contact & terms ───────────────────────── */

function ContactStep({ values, base, set, showErrors, kind, dealer }: StepProps & { dealer: BrochureDealer }) {
  const p = { values, base, set, showErrors, kind };
  return (
    <>
      <StepIntro title="Who should buyers contact?">
        Filled in from your business profile. Change it here to put a specific agent on this brochure.
      </StepIntro>
      <Group title="Contact">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField {...p} k="contact_name" />
          <TextField {...p} k="contact_phone" type="tel" inputMode="tel" />
          <TextField {...p} k="contact_whatsapp" type="tel" inputMode="tel" />
          <TextField {...p} k="contact_email" type="email" inputMode="email" />
          <TextField {...p} k="office" className="sm:col-span-2" />
          <SelectField
            {...p}
            k="cta"
            label="Call to action"
            options={withCurrent(CTA_OPTIONS[kind], values.cta)}
            hideOptional
          />
          <SelectField
            {...p}
            k="show_website"
            label="Website link"
            options={dealer.website ? [{ value: "yes", label: "Show my website" }, { value: "no", label: "Don't show" }] : [{ value: "no", label: "Website not published" }]}
            hideOptional
          />
        </div>
      </Group>
      <Group title="Terms">
        <label className="flex items-start gap-3 rounded-lg border border-border p-3 text-sm">
          <input
            type="checkbox"
            className="mt-0.5 h-4 w-4 accent-[color:var(--primary)]"
            checked={values.terms_standard === "yes"}
            onChange={(e) => set("terms_standard", e.target.checked ? "yes" : "no")}
          />
          <span>
            <span className="font-medium text-foreground">Add the standard note</span>
            <span className="mt-1 block text-muted-foreground">{standardTerms(dealer.business_name)}</span>
          </span>
        </label>
        <FieldShell k="terms_custom" label="Your terms" values={values} base={base} set={set} kind={kind} help="One per line, e.g. payment plan or RERA number. Keep internal notes out: everything here is shown to the buyer.">
          <Textarea id="terms_custom" rows={3} value={values.terms_custom} onChange={(v) => set("terms_custom", v)} />
        </FieldShell>
      </Group>
    </>
  );
}

/* ───────────────────────── step 5: review ───────────────────────── */

function ReviewStep({
  values,
  set,
  listing,
  dealer,
  accent,
  issues,
  onFix,
  dated,
  websitePublished,
}: {
  values: BrochureValues;
  set: StepProps["set"];
  listing: BrochureListing;
  dealer: BrochureDealer;
  accent: string | null;
  issues: ReturnType<typeof collectIssues>;
  onFix: (s: StepKey) => void;
  dated?: string;
  websitePublished: boolean;
}) {
  const [device, setDevice] = useState<"desktop" | "phone">("desktop");
  const view = buildView(values, { listing, dealer, dated });
  const all = buildView({ ...values, hidden: [] }, { listing, dealer, dated });
  const phone = values.contact_whatsapp || values.contact_phone;
  const wa = phone && !isFictionalPhone(phone) ? whatsappLink(phone, `Hi, I saw the brochure for ${view.title}. Please share more details.`) : undefined;

  // Everything that has a value and can be left out without breaking the brochure.
  const toggles: { key: string; label: string }[] = [];
  const push = (key: string, label: string) => {
    if (!toggles.some((t) => t.key === key)) toggles.push({ key, label });
  };
  if (values.tagline.trim()) push("tagline", "One-line summary");
  if (values.landmark.trim()) push("landmark", "Nearby landmark");
  if (values.map_url.trim()) push("map_url", "Map link");
  if (values.negotiable === "yes") push("negotiable", "Negotiable");
  for (const sec of all.sections)
    for (const r of sec.rows) if (!["price"].includes(r.key) && !r.key.startsWith("charge_")) push(r.key, r.label);
  if (values.highlights.some((h) => h.trim())) push("highlights", "Highlights");
  if (values.overview.trim()) push("overview", "Overview");
  if (values.amenities.length) push("amenities", all.amenitiesTitle);
  if (values.suitable_uses.length && all.kind === "commercial") push("suitable_uses", "Suitable for");
  if (values.photos.length) push("photos", "Photos");
  if (values.contact_whatsapp) push("contact_whatsapp", "WhatsApp number");
  if (values.contact_email) push("contact_email", "Email");
  if (values.office) push("office", "Office address");
  if (values.terms_custom.trim()) push("terms_custom", "Your terms");

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
      <div className="min-w-0 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-foreground">What the buyer will see</h3>
          <div role="radiogroup" aria-label="Preview size" className="inline-flex rounded-md border border-border p-0.5">
            {(
              [
                ["desktop", "Desktop", Monitor],
                ["phone", "Phone", Smartphone],
              ] as const
            ).map(([k, label, Icon]) => (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={device === k}
                onClick={() => setDevice(k)}
                className={cn(
                  "inline-flex h-7 items-center gap-1.5 rounded-sm px-2.5 text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  device === k ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden /> {label}
              </button>
            ))}
          </div>
        </div>
        <div className="rounded-xl bg-muted p-2 sm:p-4">
          <BrochureDocument
            view={view}
            accent={accent}
            waHref={wa}
            telHref={values.contact_phone ? `tel:${values.contact_phone.replace(/[^\d+]/g, "")}` : undefined}
            compact={device === "phone"}
            className={cn("mx-auto rounded-lg border border-border shadow-xs", device === "phone" ? "max-w-[390px]" : "max-w-[860px]")}
          />
        </div>
      </div>
      <div className="space-y-4">
        <IssuesCard issues={issues} onFix={onFix} />
        {!websitePublished ? (
          <p className="rounded-lg bg-warning-soft px-3 py-2.5 text-sm text-foreground">
            Your website isn&apos;t published, so buyers can&apos;t open brochure links yet.{" "}
            <Link href="/portal/microsite" className="font-medium text-primary underline-offset-2 hover:underline">
              Publish it
            </Link>
          </p>
        ) : null}
        <div className="rounded-lg border border-border">
          <div className="border-b border-border px-4 py-2.5">
            <p className="text-sm font-semibold text-foreground">Show on brochure</p>
            <p className="text-xs text-muted-foreground">Untick anything you don&apos;t want this buyer to see.</p>
          </div>
          <ul className="max-h-[420px] divide-y divide-border overflow-y-auto">
            {toggles.map((t) => {
              const on = !values.hidden.includes(t.key);
              return (
                <li key={t.key}>
                  <label className="flex cursor-pointer items-center gap-3 px-4 py-2 text-sm">
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-[color:var(--primary)]"
                      checked={on}
                      onChange={() => set("hidden", on ? [...values.hidden, t.key] : values.hidden.filter((h) => h !== t.key))}
                    />
                    <span className={cn(on ? "text-foreground" : "text-muted-foreground line-through")}>{t.label}</span>
                  </label>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </div>
  );
}

/* ───────────────────────── saved ───────────────────────── */

function SavedPanel({
  url,
  path,
  shareHref,
  websitePublished,
  edited,
  onKeepEditing,
}: {
  url: string;
  path: string;
  shareHref: string;
  websitePublished: boolean;
  edited: boolean;
  onKeepEditing: () => void;
}) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="mx-auto max-w-xl space-y-5 rounded-xl border border-border bg-card p-6 text-center">
      <span className="mx-auto grid h-10 w-10 place-items-center rounded-full bg-success-soft text-success">
        <Check className="h-5 w-5" aria-hidden />
      </span>
      <div>
        <h2 className="text-lg font-semibold tracking-tight text-foreground">{edited ? "Changes saved" : "Brochure saved"}</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {edited ? "The same link now shows your changes." : "Share this link with buyers. It opens on any phone and prints as a PDF."}
        </p>
      </div>
      <div className="flex items-center gap-2 rounded-md border border-border bg-muted px-3 py-2 text-left">
        <span className="min-w-0 flex-1 truncate text-sm text-foreground">{url}</span>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => {
            void navigator.clipboard?.writeText(url).then(() => setCopied(true));
          }}
        >
          {copied ? <Check /> : <Copy />} {copied ? "Copied" : "Copy"}
        </Button>
      </div>
      {!websitePublished ? (
        <p className="rounded-md bg-warning-soft px-3 py-2 text-sm text-foreground">
          Publish your website first, or this link won&apos;t open for buyers.
        </p>
      ) : null}
      <div className="flex flex-wrap justify-center gap-2">
        <Button asChild>
          <a href={shareHref} target="_blank" rel="noopener noreferrer">
            <Send /> Share on WhatsApp
          </a>
        </Button>
        <Button asChild variant="outline">
          <a href={path} target="_blank" rel="noopener noreferrer">
            <ExternalLink /> Open brochure
          </a>
        </Button>
      </div>
      <div className="flex flex-wrap justify-center gap-2 border-t border-border pt-4">
        <Button type="button" variant="ghost" onClick={onKeepEditing}>
          Keep editing
        </Button>
        <Button asChild variant="ghost">
          <Link href="/portal/brochures">All brochures</Link>
        </Button>
      </div>
    </div>
  );
}

/* ───────────────────────── side cards ───────────────────────── */

function SummaryCard({
  listing,
  values,
  kind,
  purpose,
}: {
  listing: BrochureListing | null;
  values: BrochureValues | null;
  kind: "residential" | "commercial";
  purpose: "sale" | "rent";
}) {
  if (!listing || !values) {
    return (
      <div className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">
        Pick a property to start. Its details fill in for you.
      </div>
    );
  }
  const price = Number(values.price);
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card text-sm">
      {values.photos[0] ? (
        <div className="relative aspect-[16/9] bg-muted">
          <Image src={values.photos[0].url} alt="" fill className="object-cover" sizes="300px" />
        </div>
      ) : null}
      <div className="space-y-1 p-4">
        <p className="text-xs text-muted-foreground">
          {purposeLabel(kind, purpose, listing.listing_type)} · {kind === "commercial" ? "Commercial" : "Residential"}
        </p>
        <p className="font-medium text-foreground">{values.title || listing.title}</p>
        <p className="text-muted-foreground">{[values.locality, values.city].filter(Boolean).join(", ")}</p>
        <p className="pt-1 text-lg font-semibold tabular-nums text-foreground">
          {price > 0 ? (purpose === "rent" ? `${formatInr(price)}/month` : inrCompact(price)) : "Price not set"}
        </p>
      </div>
    </div>
  );
}

function IssuesCard({ issues, onFix, compact }: { issues: ReturnType<typeof collectIssues>; onFix: (s: StepKey) => void; compact?: boolean }) {
  const blocking = issues.filter((i) => i.blocking);
  const gaps = issues.filter((i) => !i.blocking);
  if (!issues.length) {
    return (
      <p className="flex items-center gap-2 rounded-lg bg-success-soft px-3 py-2.5 text-sm text-success">
        <Check className="h-4 w-4 shrink-0" aria-hidden /> Ready to save and share
      </p>
    );
  }
  const list = (items: typeof issues, tone: "danger" | "warning") => (
    <ul className="space-y-1.5">
      {items.slice(0, compact ? 5 : 20).map((it) => (
        <li key={it.text} className="flex items-start justify-between gap-2">
          <span className="flex items-start gap-2 text-foreground">
            <AlertTriangle className={cn("mt-0.5 h-4 w-4 shrink-0", tone === "danger" ? "text-destructive" : "text-warning")} aria-hidden />
            {it.text}
          </span>
          <Button type="button" variant="link" size="sm" className="h-auto shrink-0 px-0" onClick={() => onFix(it.step)}>
            Fix
          </Button>
        </li>
      ))}
    </ul>
  );
  return (
    <div className="space-y-3">
      {blocking.length ? (
        <div className="rounded-lg bg-destructive-soft px-3 py-2.5 text-sm">
          <p className="mb-1.5 font-medium text-destructive">Needed before saving</p>
          {list(blocking, "danger")}
        </div>
      ) : null}
      {gaps.length ? (
        <div className="rounded-lg bg-warning-soft px-3 py-2.5 text-sm">
          <p className="mb-1.5 font-medium text-foreground">Missing, buyers often ask</p>
          {list(gaps, "warning")}
          {compact && gaps.length > 5 ? <p className="mt-1 text-xs text-muted-foreground">+{gaps.length - 5} more on Review</p> : null}
        </div>
      ) : null}
    </div>
  );
}

/* ───────────────────────── fields ───────────────────────── */

function withCurrent(list: string[], current: string) {
  const opts = list.map((x) => ({ value: x, label: x }));
  return current && !list.includes(current) ? [{ value: current, label: current }, ...opts] : opts;
}

type FieldBase = {
  k: keyof BrochureValues;
  values: BrochureValues;
  base: BrochureValues;
  set: StepProps["set"];
  showErrors?: boolean;
  kind: "residential" | "commercial";
  label?: string;
  help?: string;
  className?: string;
  hideOptional?: boolean;
};

/** Label row with required/optional and where the value came from; help or error under the control. */
function FieldShell({ k, values, base, set, showErrors, kind, label, help, className, hideOptional, children }: FieldBase & { children: ReactNode }) {
  const def = fieldDef(k, kind);
  const err = fieldError(k, values) || (showErrors && def?.required && !String(values[k] ?? "").trim() ? "Needed for the brochure." : "");
  const fromProperty = def?.source === "property" && Boolean(String(base[k] ?? "").trim() || (Array.isArray(base[k]) && (base[k] as unknown[]).length));
  const changed = def?.source === "property" && changedFromProperty(k, values, base);
  const id = String(k);
  return (
    <div className={cn("space-y-1.5", className)}>
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <label htmlFor={id} className="text-sm font-medium text-foreground">
          {label || def?.label || id}
          {def?.required ? (
            <span className="ml-0.5 text-destructive" aria-hidden>
              *
            </span>
          ) : hideOptional ? null : (
            <span className="ml-1.5 text-xs font-normal text-muted-foreground">optional</span>
          )}
        </label>
        {changed ? (
          <button
            type="button"
            onClick={() => set(k, base[k])}
            className="inline-flex items-center gap-1 rounded-sm text-xs text-warning hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            title="Changed for this brochure only. The property record is unchanged."
          >
            <RotateCcw className="h-3 w-3" aria-hidden /> Changed here · use property value
          </button>
        ) : fromProperty ? (
          <span className="text-xs text-muted-foreground">From property</span>
        ) : null}
      </div>
      {children}
      {err ? (
        <p id={`${id}-error`} className="text-xs text-destructive" role="alert">
          {err}
        </p>
      ) : help || def?.help ? (
        <p className="text-xs text-muted-foreground">{help || def?.help}</p>
      ) : null}
    </div>
  );
}

function TextField({
  prefix,
  suffix,
  type,
  inputMode,
  placeholder,
  maxLength,
  disabled,
  ...f
}: FieldBase & {
  prefix?: string;
  suffix?: string;
  type?: string;
  inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"];
  placeholder?: string;
  maxLength?: number;
  disabled?: boolean;
}) {
  const def = fieldDef(f.k, f.kind);
  if (def && !fieldApplies(def, f.kind, "sale") && !fieldApplies(def, f.kind, "rent")) return null;
  const err = Boolean(fieldError(f.k, f.values) || (f.showErrors && def?.required && !String(f.values[f.k] ?? "").trim()));
  return (
    <FieldShell {...f}>
      <div className="relative">
        {prefix ? (
          <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-muted-foreground">{prefix}</span>
        ) : null}
        <Input
          id={String(f.k)}
          type={type || "text"}
          inputMode={inputMode}
          autoComplete="off"
          placeholder={placeholder}
          maxLength={maxLength}
          disabled={disabled}
          value={String(f.values[f.k] ?? "")}
          onChange={(e) => f.set(f.k, e.target.value as never)}
          aria-invalid={err || undefined}
          aria-describedby={err ? `${String(f.k)}-error` : undefined}
          className={cn(prefix && "pl-7", suffix && "pr-16", inputMode === "numeric" || inputMode === "decimal" ? "tabular-nums" : "", err && "border-destructive")}
        />
        {suffix ? (
          <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-muted-foreground">{suffix}</span>
        ) : null}
      </div>
    </FieldShell>
  );
}

function SelectField({ options, ...f }: FieldBase & { options: { value: string; label: string }[] }) {
  return (
    <FieldShell {...f}>
      <select
        id={String(f.k)}
        value={String(f.values[f.k] ?? "")}
        onChange={(e) => f.set(f.k, e.target.value as never)}
        className={cn(selectClass, "h-10")}
      >
        {options.map((o) => (
          <option key={o.value + o.label} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </FieldShell>
  );
}

function Textarea({ id, value, onChange, rows = 3 }: { id: string; value: string; onChange: (v: string) => void; rows?: number }) {
  return (
    <textarea
      id={id}
      rows={rows}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm leading-6 text-foreground shadow-xs placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    />
  );
}

function ListEditor({
  items,
  onChange,
  max,
  placeholder,
  addLabel,
}: {
  items: string[];
  onChange: (v: string[]) => void;
  max: number;
  placeholder: string;
  addLabel: string;
}) {
  const rows = items.length ? items : [""];
  return (
    <div className="space-y-2">
      {rows.map((h, i) => (
        <div key={i} className="flex gap-2">
          <Input
            aria-label={`Highlight ${i + 1}`}
            value={h}
            maxLength={90}
            placeholder={i === 0 ? placeholder : ""}
            onChange={(e) => onChange(rows.map((x, j) => (j === i ? e.target.value : x)))}
          />
          {rows.length > 1 || h ? (
            <Button type="button" variant="ghost" size="icon" aria-label="Remove" onClick={() => onChange(rows.filter((_, j) => j !== i))}>
              <X />
            </Button>
          ) : null}
        </div>
      ))}
      {rows.length < max ? (
        <Button type="button" variant="outline" size="sm" onClick={() => onChange([...rows, ""])}>
          <Plus /> {addLabel}
        </Button>
      ) : null}
    </div>
  );
}

function ChipPicker({
  label,
  help,
  options,
  value,
  onChange,
  hideLabel,
}: {
  label: string;
  help?: string;
  options: string[];
  value: string[];
  onChange: (v: string[]) => void;
  hideLabel?: boolean;
}) {
  const all = [...options, ...value].filter((x, i, a) => a.indexOf(x) === i);
  return (
    <fieldset className="space-y-2">
      <legend className={cn("text-sm font-medium text-foreground", hideLabel && "sr-only")}>
        {label} <span className="text-xs font-normal text-muted-foreground">optional</span>
      </legend>
      {help ? <p className="text-xs text-muted-foreground">{help}</p> : null}
      {all.length === 0 ? <p className="text-sm text-muted-foreground">Nothing listed on the property yet.</p> : null}
      <div className="flex flex-wrap gap-2">
        {all.map((o) => {
          const on = value.includes(o);
          return (
            <button
              key={o}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(on ? value.filter((v) => v !== o) : [...value, o])}
              className={cn(
                "inline-flex h-8 items-center gap-1.5 rounded-md border px-3 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                on ? "border-primary bg-brand-soft text-brand-soft-foreground" : "border-border text-muted-foreground hover:text-foreground",
              )}
            >
              {on ? <Check className="h-3.5 w-3.5" aria-hidden /> : null}
              {o}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

/* ───────────────────────── layout bits ───────────────────────── */

function Stepper({ step, onStep }: { step: StepKey; onStep: (s: StepKey) => void }) {
  const current = STEPS.findIndex((s) => s.key === step);
  return (
    <nav aria-label="Brochure steps">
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
                <span className={cn("hidden truncate text-sm md:block", isCurrent ? "font-medium text-foreground" : "text-muted-foreground group-hover:text-foreground")}>
                  {s.label}
                </span>
              </button>
              {i < STEPS.length - 1 ? <span className={cn("h-px min-w-3 flex-1", done ? "bg-primary" : "bg-border")} aria-hidden /> : null}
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

function Group({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="space-y-4 border-t border-border pt-5 first:border-t-0 first:pt-0">
      <div>
        <h3 className="text-sm font-semibold text-foreground">{title}</h3>
        {note ? <p className="text-xs text-muted-foreground">{note}</p> : null}
      </div>
      {children}
    </section>
  );
}

function Thumb({ src, large }: { src?: string | null; large?: boolean }) {
  const size = large ? "h-14 w-20" : "h-10 w-14";
  if (!src)
    return (
      <span className={cn("grid shrink-0 place-items-center rounded-md bg-muted text-muted-foreground", size)}>
        <ImageOff className="h-4 w-4" aria-hidden />
      </span>
    );
  return (
    <span className={cn("relative block shrink-0 overflow-hidden rounded-md bg-muted", size)}>
      <Image src={src} alt="" fill className="object-cover" sizes="80px" />
    </span>
  );
}

function ListingCard({ l }: { l: BrochureListing }) {
  return (
    <div className="flex items-center gap-3 rounded-lg border border-border p-3">
      <Thumb src={l.images?.[0]} large />
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium text-foreground">{l.title}</p>
        <p className="truncate text-sm text-muted-foreground">{[l.property_code, l.locality, l.city].filter(Boolean).join(" · ")}</p>
      </div>
      <p className="shrink-0 text-sm text-muted-foreground">Property can&apos;t change on an existing brochure</p>
    </div>
  );
}
