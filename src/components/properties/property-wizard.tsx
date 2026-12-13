"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, Check, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, selectClass } from "@/components/leads/field";
import type { Listing } from "@/lib/types";
import { cn, formatPropertyAddress } from "@/lib/utils";
import { AttachmentsManager, type PropertyAttachment } from "./attachments-manager";
import { MediaManager } from "./media-manager";
import { AVAILABILITY_OPTIONS, INTENT_LABEL, availabilityLabel, exactPrice, isMonthly, listingPrice } from "./listing-format";
import { PropertyThumb } from "./property-thumb";

type BrandOption = { id: string; name: string; is_default: boolean };
type ProjectOption = { id: string; name: string; brand_id: string };

const STEPS = [
  { key: "basics", label: "Basics" },
  { key: "location", label: "Location & features" },
  { key: "media", label: "Photos & video" },
  { key: "review", label: "Review" },
] as const;
type StepKey = (typeof STEPS)[number]["key"];

const PROPERTY_TYPES = [
  "Apartment",
  "Builder floor",
  "Independent house",
  "Villa",
  "Penthouse",
  "Plot",
  "Office",
  "Shop",
  "Showroom",
  "Warehouse",
];
const FURNISHING = ["Unfurnished", "Semi-Furnished", "Fully Furnished"];
const AREA_UNITS = [
  { value: "sqft", label: "sq ft" },
  { value: "sqyd", label: "sq yd (gaj)" },
  { value: "sqm", label: "sq m" },
  { value: "acre", label: "acre" },
];

/** Which step each field lives on, so errors can send the user to the right place. */
const FIELD_STEP: Record<string, StepKey> = {
  title: "basics",
  property_code: "basics",
  price: "basics",
  city: "location",
  locality: "location",
};

type Values = {
  title: string;
  property_code: string;
  property_type: string;
  listing_type: string;
  category: string;
  price: string;
  negotiable: boolean;
  city: string;
  locality: string;
  state: string;
  pincode: string;
  address: string;
  area: string;
  area_unit: string;
  bhk: string;
  bathrooms: string;
  furnishing: string;
  availability: string;
  description: string;
  featured: boolean;
};

const str = (v: unknown) => (v == null ? "" : String(v));
/** Parse INR with optional Indian units: "1.5 cr", "80 lakh", "45,00,000". */
function num(v: string) {
  const raw = v.trim().toLowerCase().replace(/[₹,\s]/g, "").replace(/^rs\.?/, "");
  if (!raw) return Number.NaN;
  const m = raw.match(/^(\d+(?:\.\d+)?)(l|lac|lakh|lakhs|cr|crore|crores|k)?$/);
  if (!m) return Number.NaN;
  const n = Number(m[1]);
  const unit = m[2] || "";
  if (unit.startsWith("l")) return Math.round(n * 100_000);
  if (unit.startsWith("c")) return Math.round(n * 10_000_000);
  if (unit === "k") return Math.round(n * 1_000);
  return n;
}

function initialValues(l?: Partial<Listing>): Values {
  return {
    title: str(l?.title),
    property_code: str(l?.property_code),
    property_type: l?.property_type || "Apartment",
    listing_type: l?.listing_type === "sell" ? "buy" : l?.listing_type || "buy",
    category: l?.category || "residential",
    price: l?.price != null && Number(l.price) > 0 ? String(Number(l.price)) : "",
    negotiable: l?.negotiable !== false,
    city: str(l?.city),
    locality: str(l?.locality),
    state: str(l?.state),
    pincode: str(l?.pincode),
    address: str(l?.address),
    area: l?.area != null ? String(Number(l.area)) : "",
    area_unit: l?.area_unit || "sqft",
    bhk: l?.bhk != null ? String(Number(l.bhk)) : "",
    bathrooms: l?.bathrooms != null ? String(Number(l.bathrooms)) : "",
    furnishing: str(l?.furnishing),
    availability: l?.availability || "available",
    description: str(l?.description),
    featured: Boolean(l?.featured),
  };
}

/** The API needs a title and a code to save. */
function saveErrors(v: Values) {
  const e: Record<string, string> = {};
  if (!v.title.trim()) e.title = "Add a title";
  if (!v.property_code.trim()) e.property_code = "Add a property code";
  if (v.price.trim() && (Number.isNaN(num(v.price)) || num(v.price) < 0)) {
    e.price = "Enter a price like 13200000, 1.32 cr, or 80 lakh";
  }
  return e;
}

/** A published listing also needs a price and where it is, as the old form required. */
function publishErrors(v: Values) {
  const e = saveErrors(v);
  if (!e.price && !(num(v.price) > 0)) e.price = "Add the price to publish";
  if (!v.city.trim()) e.city = "Add the city to publish";
  if (!v.locality.trim()) e.locality = "Add the locality to publish";
  return e;
}

export function PropertyWizard({
  initial,
  mode,
  initialAttachments,
  directUpload,
}: {
  initial?: Partial<Listing>;
  mode: "create" | "edit";
  initialAttachments?: { floor_plans: PropertyAttachment[]; documents: PropertyAttachment[] };
  directUpload?: boolean;
}) {
  const router = useRouter();
  const [step, setStep] = useState<StepKey>("basics");
  const [v, setV] = useState<Values>(() => initialValues(initial));
  const [images, setImages] = useState<string[]>(() => (Array.isArray(initial?.images) ? initial.images.filter(Boolean) : []));
  const [video, setVideo] = useState(initial?.video_url || "");
  const [floorPlans, setFloorPlans] = useState<PropertyAttachment[]>(() => initialAttachments?.floor_plans ?? []);
  const [documents, setDocuments] = useState<PropertyAttachment[]>(() => initialAttachments?.documents ?? []);
  const [active, setActive] = useState(mode === "edit" ? initial?.active !== false : true);
  const [brands, setBrands] = useState<BrandOption[]>([]);
  const [projects, setProjects] = useState<ProjectOption[]>([]);
  const [brandId, setBrandId] = useState(initial?.brand_id || "");
  const [projectId, setProjectId] = useState(initial?.project_id || "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState<"draft" | "publish" | "save" | null>(null);
  const [uploading, setUploading] = useState(false);
  const topRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const res = await fetch("/api/brands");
      if (!res.ok) return;
      const data = (await res.json()) as { brands?: BrandOption[]; projects?: ProjectOption[] };
      if (cancelled) return;
      const nextBrands = data.brands || [];
      setBrands(nextBrands);
      setProjects(data.projects || []);
      setBrandId((current) => {
        if (current) return current;
        const def = nextBrands.find((b) => b.is_default) || nextBrands[0];
        return def?.id || "";
      });
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const set = <K extends keyof Values>(k: K) => (value: Values[K]) => {
    setV((s) => ({ ...s, [k]: value }));
    if (errors[k]) setErrors((x) => ({ ...x, [k]: "" }));
  };
  // Photos, floor plans and documents each report their own uploads.
  const busyParts = useRef<Record<string, boolean>>({});
  const setBusyPart = useCallback((part: string, b: boolean) => {
    busyParts.current[part] = b;
    setUploading(Object.values(busyParts.current).some(Boolean));
  }, []);
  const onBusy = useCallback((b: boolean) => setBusyPart("media", b), [setBusyPart]);
  const onPlansBusy = useCallback((b: boolean) => setBusyPart("plans", b), [setBusyPart]);
  const onDocsBusy = useCallback((b: boolean) => setBusyPart("docs", b), [setBusyPart]);

  const stepIndex = STEPS.findIndex((s) => s.key === step);
  const filteredProjects = projects.filter((p) => !brandId || p.brand_id === brandId);
  const missingToPublish = useMemo(() => publishErrors(v), [v]);
  const canSave = Object.keys(saveErrors(v)).length === 0;

  function go(next: StepKey) {
    setStep(next);
    topRef.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  }

  function showErrors(e: Record<string, string>) {
    setErrors(e);
    const first = Object.keys(e)[0];
    const target = first ? FIELD_STEP[first] : undefined;
    if (target && target !== step) setStep(target);
    setTimeout(() => document.getElementById(first)?.focus(), 50);
  }

  function next() {
    if (step === "basics") {
      const e = saveErrors(v);
      if (Object.keys(e).length) return showErrors(e);
    }
    go(STEPS[Math.min(stepIndex + 1, STEPS.length - 1)].key);
  }

  async function save(kind: "draft" | "publish" | "save") {
    const publishing = kind === "publish" || (kind === "save" && active);
    const e = publishing ? publishErrors(v) : saveErrors(v);
    if (Object.keys(e).length) {
      showErrors(e);
      setFormError(
        publishing && Object.keys(saveErrors(v)).length === 0
          ? "A few details are needed before this can go on your website. You can save it as a draft instead."
          : null,
      );
      return;
    }
    if (uploading) {
      setFormError("Wait for the uploads to finish, then save.");
      return;
    }
    setFormError(null);
    setPending(kind);
    const nextActive = kind === "draft" ? false : kind === "publish" ? true : active;
    // Same fields the old form sent, plus photos, video, area unit and website visibility.
    const payload = {
      property_code: v.property_code.trim(),
      title: v.title.trim(),
      property_type: v.property_type.trim() || "Apartment",
      listing_type: v.listing_type || "buy",
      category: v.category || "residential",
      city: v.city.trim(),
      locality: v.locality.trim(),
      address: v.address.trim() || null,
      price: v.price.trim() ? num(v.price) : 0,
      bhk: v.bhk ? Number(v.bhk) : null,
      bathrooms: v.bathrooms ? Number(v.bathrooms) : null,
      area: v.area ? Number(v.area) : null,
      area_unit: v.area_unit || "sqft",
      furnishing: v.furnishing.trim() || null,
      description: v.description.trim() || null,
      availability: v.availability || "available",
      featured: v.featured,
      active: nextActive,
      negotiable: v.negotiable,
      brand_id: brandId || null,
      project_id: projectId || null,
      state: v.state.trim() || null,
      pincode: v.pincode.trim() || null,
      images,
      // "" clears a removed video on edit; the API keeps the old value for null.
      video_url: video.trim() || (mode === "edit" ? "" : null),
      floor_plans: floorPlans.map((a) => a.url),
      documents: documents.map((a) => a.url),
    };
    try {
      const res = await fetch(mode === "create" ? "/api/listings" : `/api/listings/${initial?.id}`, {
        method: mode === "create" ? "POST" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFormError(
          typeof data.error === "string"
            ? /duplicate|unique/i.test(data.error)
              ? "This property code is already used. Pick a different code."
              : data.error
            : "Couldn't save. Try again.",
        );
        if (typeof data.error === "string" && /duplicate|unique/i.test(data.error)) {
          showErrors({ property_code: "This code is already used" });
        }
        return;
      }
      router.push(`/portal/properties/${data.listing.id}`);
      router.refresh();
    } catch {
      setFormError("No connection. Your details are still here, try saving again.");
    } finally {
      setPending(null);
    }
  }

  const priceN = num(v.price);
  const priceHint =
    v.price.trim() && priceN > 0
      ? `${exactPrice(priceN, v.listing_type)}${isMonthly(v.listing_type) ? "" : ` · shows as ${listingPrice(priceN, v.listing_type)}`}`
      : isMonthly(v.listing_type)
        ? "Monthly rent in rupees"
        : "Full price in rupees, e.g. 13200000 or 1.32 cr";

  return (
    <div ref={topRef} className="scroll-mt-20 space-y-5">
      <Stepper step={step} onStep={go} />

      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="space-y-5 p-5 sm:p-6">
          {step === "basics" ? (
            <>
              <StepIntro>Add the essentials first. Only fields marked * are needed to save; you can finish the rest later.</StepIntro>
              <div className="grid gap-4 md:grid-cols-2">
                <Field id="title" label="Title" required error={errors.title}>
                  <Input
                    id="title"
                    value={v.title}
                    onChange={(e) => set("title")(e.target.value)}
                    placeholder="e.g. 3BHK with terrace, Sector 65"
                    aria-invalid={Boolean(errors.title)}
                    maxLength={200}
                  />
                </Field>
                <Field
                  id="property_code"
                  label="Property code"
                  required
                  error={errors.property_code}
                  help={mode === "edit" ? "The code can't be changed after saving." : "Your own short code, e.g. ACR-402"}
                >
                  <Input
                    id="property_code"
                    value={v.property_code}
                    onChange={(e) => set("property_code")(e.target.value)}
                    placeholder="e.g. ACR-402"
                    disabled={mode === "edit"}
                    aria-invalid={Boolean(errors.property_code)}
                    maxLength={60}
                  />
                </Field>
                <Field id="brand_id" label="Brand" hideOptional help={brands.length <= 1 ? undefined : "Which of your brands lists this property"}>
                  <select
                    id="brand_id"
                    value={brandId}
                    onChange={(e) => {
                      setBrandId(e.target.value);
                      setProjectId("");
                    }}
                    className={selectClass}
                  >
                    <option value="">Default brand</option>
                    {brands.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                        {b.is_default ? " (default)" : ""}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field id="project_id" label="Project">
                  <select id="project_id" value={projectId} onChange={(e) => setProjectId(e.target.value)} className={selectClass}>
                    <option value="">No project</option>
                    {filteredProjects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field id="property_type" label="Type" hideOptional help="Pick one or type your own">
                  <Input
                    id="property_type"
                    list="property-type-options"
                    value={v.property_type}
                    onChange={(e) => set("property_type")(e.target.value)}
                    placeholder="Apartment"
                  />
                  <datalist id="property-type-options">
                    {PROPERTY_TYPES.map((t) => (
                      <option key={t} value={t} />
                    ))}
                  </datalist>
                </Field>
                <Field id="listing_type" label="Intent" hideOptional>
                  <select id="listing_type" value={v.listing_type} onChange={(e) => set("listing_type")(e.target.value)} className={selectClass}>
                    <option value="buy">For sale</option>
                    <option value="rent">For rent</option>
                    <option value="lease">For lease</option>
                  </select>
                </Field>
                <Field id="category" label="Category" hideOptional>
                  <select id="category" value={v.category} onChange={(e) => set("category")(e.target.value)} className={selectClass}>
                    <option value="residential">Residential</option>
                    <option value="commercial">Commercial</option>
                    <option value="industrial">Industrial</option>
                  </select>
                </Field>
                <PublishField id="price" label={isMonthly(v.listing_type) ? "Rent per month (₹)" : "Price (₹)"} error={errors.price} help={priceHint}>
                  <Input
                    id="price"
                    inputMode="decimal"
                    value={v.price}
                    onChange={(e) => set("price")(e.target.value)}
                    placeholder={isMonthly(v.listing_type) ? "e.g. 78000" : "e.g. 1.32 cr"}
                    aria-invalid={Boolean(errors.price)}
                    className="tabular"
                  />
                </PublishField>
                <label className="flex items-center gap-2 self-start text-sm text-foreground md:col-start-2 md:-mt-1">
                  <input
                    type="checkbox"
                    checked={v.negotiable}
                    onChange={(e) => set("negotiable")(e.target.checked)}
                    className="h-4 w-4 accent-[var(--primary)]"
                  />
                  Price is negotiable
                </label>
              </div>
            </>
          ) : null}

          {step === "location" ? (
            <>
              <StepIntro>Where the property is and what it offers. Buyers filter by these on your website.</StepIntro>
              <div className="grid gap-4 md:grid-cols-2">
                <PublishField id="city" label="City" error={errors.city}>
                  <Input id="city" value={v.city} onChange={(e) => set("city")(e.target.value)} placeholder="e.g. Gurugram" aria-invalid={Boolean(errors.city)} />
                </PublishField>
                <PublishField id="locality" label="Locality" error={errors.locality}>
                  <Input id="locality" value={v.locality} onChange={(e) => set("locality")(e.target.value)} placeholder="e.g. Sector 65" aria-invalid={Boolean(errors.locality)} />
                </PublishField>
                <Field id="address" label="Address" className="md:col-span-2">
                  <Input id="address" value={v.address} onChange={(e) => set("address")(e.target.value)} placeholder="Tower, building or street" />
                </Field>
                <Field id="state" label="State">
                  <Input id="state" value={v.state} onChange={(e) => set("state")(e.target.value)} placeholder="e.g. Haryana" />
                </Field>
                <Field id="pincode" label="Pincode">
                  <Input id="pincode" inputMode="numeric" value={v.pincode} onChange={(e) => set("pincode")(e.target.value)} placeholder="e.g. 122018" maxLength={10} />
                </Field>
              </div>
              <div className="border-t border-border pt-5">
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <Field id="area" label="Area">
                    <div className="flex">
                      <Input
                        id="area"
                        type="number"
                        min={0}
                        value={v.area}
                        onChange={(e) => set("area")(e.target.value)}
                        className="rounded-r-none"
                      />
                      <select
                        aria-label="Area unit"
                        value={v.area_unit}
                        onChange={(e) => set("area_unit")(e.target.value)}
                        className={cn(selectClass, "w-auto rounded-l-none border-l-0")}
                      >
                        {AREA_UNITS.some((u) => u.value === v.area_unit) ? null : <option value={v.area_unit}>{v.area_unit}</option>}
                        {AREA_UNITS.map((u) => (
                          <option key={u.value} value={u.value}>
                            {u.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </Field>
                  <Field id="bhk" label="Bedrooms (BHK)">
                    <Input id="bhk" type="number" step="0.5" min={0} value={v.bhk} onChange={(e) => set("bhk")(e.target.value)} />
                  </Field>
                  <Field id="bathrooms" label="Bathrooms">
                    <Input id="bathrooms" type="number" step="0.5" min={0} value={v.bathrooms} onChange={(e) => set("bathrooms")(e.target.value)} />
                  </Field>
                  <Field id="furnishing" label="Furnishing">
                    <select id="furnishing" value={v.furnishing} onChange={(e) => set("furnishing")(e.target.value)} className={selectClass}>
                      <option value="">Not set</option>
                      {v.furnishing && !FURNISHING.includes(v.furnishing) ? <option value={v.furnishing}>{v.furnishing}</option> : null}
                      {FURNISHING.map((f) => (
                        <option key={f} value={f}>
                          {f}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field id="availability" label="Availability" hideOptional className="sm:col-span-2 lg:col-span-1">
                    <select id="availability" value={v.availability} onChange={(e) => set("availability")(e.target.value)} className={selectClass}>
                      {AVAILABILITY_OPTIONS.some((o) => o.value === v.availability) ? null : (
                        <option value={v.availability}>{availabilityLabel(v.availability)}</option>
                      )}
                      {AVAILABILITY_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>
              </div>
              <Field id="description" label="Description">
                <textarea
                  id="description"
                  rows={4}
                  value={v.description}
                  onChange={(e) => set("description")(e.target.value)}
                  placeholder="What makes this property worth a visit? Floor, facing, parking, nearby schools…"
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </Field>
              <label className="flex items-start gap-2 text-sm text-foreground">
                <input
                  type="checkbox"
                  checked={v.featured}
                  onChange={(e) => set("featured")(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-[var(--primary)]"
                />
                <span>
                  Featured property
                  <span className="block text-xs text-muted-foreground">Shown first in your inventory and on your website.</span>
                </span>
              </label>
            </>
          ) : null}

          {step === "media" ? (
            <>
              <StepIntro>Good photos get more enquiries. You can skip this and add them later.</StepIntro>
              <MediaManager
                images={images}
                setImages={setImages}
                video={video}
                setVideo={setVideo}
                onBusyChange={onBusy}
                listingId={mode === "edit" ? initial?.id : undefined}
                directUpload={directUpload}
              />
              <AttachmentsManager
                role="floor_plan"
                items={floorPlans}
                setItems={setFloorPlans}
                listingId={mode === "edit" ? initial?.id : undefined}
                directUpload={directUpload}
                onBusyChange={onPlansBusy}
              />
              <AttachmentsManager
                role="document"
                items={documents}
                setItems={setDocuments}
                listingId={mode === "edit" ? initial?.id : undefined}
                directUpload={directUpload}
                onBusyChange={onDocsBusy}
              />
            </>
          ) : null}

          {step === "review" ? (
            <Review
              v={v}
              images={images}
              video={video}
              fileCounts={{ plans: floorPlans.length, docs: documents.length }}
              brand={brands.find((b) => b.id === brandId)?.name}
              project={projects.find((p) => p.id === projectId)?.name}
              missing={missingToPublish}
              onEdit={go}
              mode={mode}
              active={active}
              setActive={setActive}
            />
          ) : null}
        </div>

        {formError ? (
          <p className="mx-5 mb-4 rounded-md bg-destructive-soft px-3 py-2 text-sm text-destructive sm:mx-6" role="alert">
            {formError}
          </p>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-card px-5 py-3 sm:px-6">
          <span className="text-sm text-muted-foreground">
            Step {stepIndex + 1} of {STEPS.length}
            {uploading ? <span className="ml-2 inline-flex items-center gap-1"><Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> Uploading…</span> : null}
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {stepIndex > 0 ? (
              <Button type="button" variant="ghost" onClick={() => go(STEPS[stepIndex - 1].key)}>
                <ArrowLeft /> Back
              </Button>
            ) : (
              <Button asChild variant="ghost">
                <Link href={mode === "edit" && initial?.id ? `/portal/properties/${initial.id}` : "/portal/properties"}>Cancel</Link>
              </Button>
            )}
            {mode === "create" ? (
              <>
                <Button
                  type="button"
                  variant="outline"
                  disabled={pending !== null || uploading || !canSave}
                  title={canSave ? "Saves without showing it on your website" : "Add a title and property code to save"}
                  onClick={() => save("draft")}
                >
                  {pending === "draft" ? <Loader2 className="animate-spin" /> : null}
                  Save draft
                </Button>
                {step === "review" ? (
                  <Button type="button" disabled={pending !== null || uploading} onClick={() => save("publish")}>
                    {pending === "publish" ? <Loader2 className="animate-spin" /> : <Check />}
                    Publish property
                  </Button>
                ) : (
                  <Button type="button" onClick={next}>
                    Continue <ArrowRight />
                  </Button>
                )}
              </>
            ) : (
              <>
                {step !== "review" ? (
                  <Button type="button" variant="outline" onClick={next}>
                    Next <ArrowRight />
                  </Button>
                ) : null}
                <Button type="button" disabled={pending !== null || uploading} onClick={() => save("save")}>
                  {pending === "save" ? <Loader2 className="animate-spin" /> : null}
                  Save changes
                </Button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function Stepper({ step, onStep }: { step: StepKey; onStep: (s: StepKey) => void }) {
  const current = STEPS.findIndex((s) => s.key === step);
  return (
    <nav aria-label="Steps">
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
                    "grid h-7 w-7 shrink-0 place-items-center rounded-full border text-xs font-medium tabular transition-colors",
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
                    "hidden truncate text-sm sm:block",
                    isCurrent ? "font-medium text-foreground" : "text-muted-foreground group-hover:text-foreground",
                  )}
                >
                  {s.label}
                </span>
              </button>
              {i < STEPS.length - 1 ? (
                <span className={cn("h-px min-w-4 flex-1", done ? "bg-primary" : "bg-border")} aria-hidden />
              ) : null}
            </li>
          );
        })}
      </ol>
      <p className="mt-2 text-sm font-medium text-foreground sm:hidden">{STEPS[current].label}</p>
    </nav>
  );
}

function StepIntro({ children }: { children: ReactNode }) {
  return <p className="text-sm text-muted-foreground">{children}</p>;
}

/** Optional to save, needed to publish. */
function PublishField({
  id,
  label,
  error,
  help,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  help?: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="text-sm font-medium text-foreground">
        {label}
        <span className="ml-1.5 text-xs font-normal text-muted-foreground">needed to publish</span>
      </label>
      {children}
      {error ? (
        <p className="text-xs text-destructive" role="alert">
          {error}
        </p>
      ) : help ? (
        <p className="text-xs text-muted-foreground">{help}</p>
      ) : null}
    </div>
  );
}

function Review({
  v,
  images,
  video,
  fileCounts,
  brand,
  project,
  missing,
  onEdit,
  mode,
  active,
  setActive,
}: {
  v: Values;
  images: string[];
  video: string;
  fileCounts: { plans: number; docs: number };
  brand?: string;
  project?: string;
  missing: Record<string, string>;
  onEdit: (s: StepKey) => void;
  mode: "create" | "edit";
  active: boolean;
  setActive: (b: boolean) => void;
}) {
  const missingList = Object.values(missing);
  const priceN = num(v.price);
  const specs = [
    v.bhk ? `${v.bhk} BHK` : null,
    v.bathrooms ? `${v.bathrooms} bath` : null,
    v.area ? `${v.area} ${AREA_UNITS.find((u) => u.value === v.area_unit)?.label || v.area_unit}` : null,
    v.furnishing || null,
  ].filter(Boolean);

  return (
    <div className="space-y-5">
      <div className="flex items-start gap-4">
        <PropertyThumb src={images[0]} category={v.category} className="h-16 w-20" />
        <div className="min-w-0">
          <p className="break-words text-lg font-semibold text-foreground">{v.title || "Untitled property"}</p>
          <p className="text-sm text-muted-foreground">
            {[v.property_code, [v.locality, v.city].filter(Boolean).join(", ")].filter(Boolean).join(" · ") || "No location yet"}
          </p>
          <p className="mt-1 text-base font-semibold tabular text-foreground">
            {priceN > 0 ? listingPrice(priceN, v.listing_type) : <span className="font-normal text-muted-foreground">Price not set</span>}
            {priceN > 0 && !isMonthly(v.listing_type) ? (
              <span className="ml-2 text-xs font-normal text-muted-foreground">{exactPrice(priceN)}</span>
            ) : null}
          </p>
        </div>
      </div>

      {missingList.length ? (
        <div className="rounded-lg border border-border bg-warning-soft px-4 py-3 text-sm">
          <p className="font-medium text-warning">Before this can go on your website</p>
          <ul className="mt-1 list-disc pl-5 text-foreground">
            {missingList.map((m) => (
              <li key={m}>{m.replace(/ to publish$/, "")}</li>
            ))}
          </ul>
          <p className="mt-1 text-xs text-muted-foreground">You can still save it as a draft now.</p>
        </div>
      ) : null}

      <dl className="divide-y divide-border rounded-lg border border-border">
        <ReviewRow label="Basics" onEdit={() => onEdit("basics")}>
          {[INTENT_LABEL[v.listing_type] || v.listing_type, v.property_type, v.category.charAt(0).toUpperCase() + v.category.slice(1), brand, project]
            .filter(Boolean)
            .join(" · ")}
          {v.negotiable ? " · negotiable" : ""}
        </ReviewRow>
        <ReviewRow label="Location" onEdit={() => onEdit("location")}>
          {formatPropertyAddress({
            address: v.address,
            locality: v.locality,
            city: v.city,
            state: v.state,
            pincode: v.pincode,
          }) || "Not added"}
        </ReviewRow>
        <ReviewRow label="Features" onEdit={() => onEdit("location")}>
          {[...specs, availabilityLabel(v.availability), v.featured ? "Featured" : null].filter(Boolean).join(" · ")}
        </ReviewRow>
        <ReviewRow label="Photos & video" onEdit={() => onEdit("media")}>
          {images.length ? `${images.length} ${images.length === 1 ? "photo" : "photos"}` : "No photos"}
          {video ? " · 1 video" : ""}
          {fileCounts.plans ? ` · ${fileCounts.plans} floor ${fileCounts.plans === 1 ? "plan" : "plans"}` : ""}
          {fileCounts.docs ? ` · ${fileCounts.docs} ${fileCounts.docs === 1 ? "document" : "documents"}` : ""}
        </ReviewRow>
      </dl>

      {mode === "edit" ? (
        <label className="flex items-start gap-2 rounded-lg border border-border px-4 py-3 text-sm text-foreground">
          <input
            type="checkbox"
            checked={active}
            onChange={(e) => setActive(e.target.checked)}
            className="mt-0.5 h-4 w-4 accent-[var(--primary)]"
          />
          <span>
            Show on my website
            <span className="block text-xs text-muted-foreground">
              Turn off to keep it as a draft. Only you and your team see drafts.
            </span>
          </span>
        </label>
      ) : (
        <p className="text-sm text-muted-foreground">
          <b className="font-medium text-foreground">Publish</b> puts it on your website now.{" "}
          <b className="font-medium text-foreground">Save draft</b> keeps it private until you publish it from the inventory.
        </p>
      )}
    </div>
  );
}

function ReviewRow({ label, onEdit, children }: { label: string; onEdit: () => void; children: ReactNode }) {
  return (
    <div className="flex items-start gap-3 px-4 py-3">
      <dt className="w-32 shrink-0 text-sm text-muted-foreground">{label}</dt>
      <dd className="min-w-0 flex-1 break-words text-sm text-foreground">{children}</dd>
      <Button type="button" variant="ghost" size="sm" className="h-7 shrink-0 px-2" onClick={onEdit}>
        Edit
      </Button>
    </div>
  );
}
