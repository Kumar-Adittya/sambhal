"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type DragEvent } from "react";
import { CheckCircle2, Download, FileSpreadsheet, Loader2, Upload, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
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
import { cn } from "@/lib/utils";
import { listingPrice } from "./listing-format";

type Brand = { id: string; name: string; is_default: boolean };
type PreviewRow = {
  row_index: number;
  errors: string[];
  property_code?: string;
  duplicate_of?: string;
  values?: Record<string, string>;
};
type Preview = { total_rows: number; rows?: PreviewRow[] };
type Stats = { created?: number; updated?: number; skipped?: number; errors?: number };

const TEMPLATE_HREF = "/api/inventory/csv?action=template";
/** Mirrors the row checks the importer runs (src/lib/inventory/csv.ts). */
const REQUIRED_COLUMNS = new Set(["property_title", "property_type", "transaction_type", "city", "locality", "price"]);
const COLUMN_HELP: Record<string, string> = {
  property_title: "Listing title",
  property_type: "Apartment, Villa, Plot, Office…",
  transaction_type: "Sell, Buy, Rent or Lease",
  category: "residential or commercial",
  project: "Project name, if any",
  price: "Number only, e.g. 12500000",
  area: "Number only",
  area_unit: "sqft (default), sqyd…",
  bedrooms: "BHK",
  bathrooms: "Number",
  furnishing: "Unfurnished, Semi-Furnished…",
  floor: "Floor number",
  locality: "Sector or area",
  city: "City",
  state: "State",
  pincode: "6-digit PIN",
  description: "Short description",
  amenities: "Separate with | e.g. pool|gym",
  availability_status: "available, sold, rented…",
  property_code: "Your code. Same code updates that property",
};

export function ImportInventoryButton({ brands, columns }: { brands: Brand[]; columns: readonly string[] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        <Upload /> Import CSV
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        {open ? <ImportFlow brands={brands} columns={columns} onClose={() => setOpen(false)} /> : null}
      </Dialog>
    </>
  );
}

function ImportFlow({ brands, columns, onClose }: { brands: Brand[]; columns: readonly string[]; onClose: () => void }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [brandId, setBrandId] = useState(brands.find((b) => b.is_default)?.id || brands[0]?.id || "");
  const [file, setFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const [jobId, setJobId] = useState<string | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [pending, setPending] = useState<"preview" | "import" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);

  function choose(next: File | undefined | null) {
    setError(null);
    if (!next) return;
    if (!/\.csv$/i.test(next.name) && next.type !== "text/csv") {
      setError("Only .csv files work here. In Excel or Google Sheets use File → Download → CSV.");
      return;
    }
    setFile(next);
  }

  function onDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragging(false);
    choose(e.dataTransfer.files?.[0]);
  }

  async function checkFile() {
    if (!file) return;
    setPending("preview");
    setError(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      if (brandId) fd.append("brand_id", brandId);
      const res = await fetch("/api/inventory/csv", { method: "POST", body: fd });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(
          data.error ||
            (data.feature ? "CSV import isn't part of your current plan. Ask your admin to upgrade." : "Couldn't read the file."),
        );
        return;
      }
      setJobId(data.job_id || null);
      setPreview(data.preview || null);
    } catch {
      setError("Couldn't check the file. Check your connection and try again.");
    } finally {
      setPending(null);
    }
  }

  async function runImport() {
    if (!jobId) return;
    setPending("import");
    setError(null);
    try {
      const res = await fetch("/api/inventory/csv", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "confirm", job_id: jobId, mode: "upsert" }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Import failed");
        return;
      }
      setStats(data.stats || {});
      router.refresh();
    } catch {
      setError("Import didn't finish. Check your connection and try again.");
    } finally {
      setPending(null);
    }
  }

  function startOver() {
    setPreview(null);
    setJobId(null);
    setError(null);
  }

  const brandName = brands.find((b) => b.id === brandId)?.name;

  if (stats) {
    const created = stats.created ?? 0;
    const updated = stats.updated ?? 0;
    const skipped = stats.skipped ?? 0;
    return (
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Import finished</DialogTitle>
        </DialogHeader>
        <DialogBody className="space-y-3 text-sm">
          <p className="flex items-center gap-2 text-base font-medium">
            <CheckCircle2 className="h-5 w-5 text-success" aria-hidden />
            {created} added · {updated} updated
          </p>
          {skipped > 0 ? (
            <p className="text-muted-foreground">
              {skipped} {skipped === 1 ? "row was" : "rows were"} skipped. Rows with missing details are skipped, and
              properties you added by hand are never overwritten by a file. Fix the rows and import again.
            </p>
          ) : (
            <p className="text-muted-foreground">Every row in the file was imported.</p>
          )}
        </DialogBody>
        <DialogFooter>
          <Button onClick={onClose}>Done</Button>
        </DialogFooter>
      </DialogContent>
    );
  }

  const rows = preview?.rows || [];
  const sampleOnly = (preview?.total_rows ?? 0) > rows.length;
  const bad = rows.filter((r) => r.errors.length).length;
  const updates = rows.filter((r) => !r.errors.length && r.duplicate_of).length;
  const ready = rows.length - bad;

  return (
    <DialogContent wide>
      <DialogHeader>
        <DialogTitle>Import properties from CSV</DialogTitle>
        <DialogDescription>
          {preview
            ? "Check the rows below. Nothing is saved until you press Import."
            : "Add many properties at once from a spreadsheet. You'll see a preview before anything is saved."}
        </DialogDescription>
      </DialogHeader>
      <DialogBody className="space-y-4">
        {!preview ? (
          <>
            {brands.length > 1 ? (
              <div className="space-y-1.5">
                <label htmlFor="csv-brand" className="text-sm font-medium text-foreground">
                  Add these properties under
                </label>
                <select
                  id="csv-brand"
                  value={brandId}
                  onChange={(e) => setBrandId(e.target.value)}
                  className="flex h-9 w-full max-w-sm rounded-md border border-border bg-card px-3 text-sm text-foreground shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {brands.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                      {b.is_default ? " (default)" : ""}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={onDrop}
              className={cn(
                "rounded-lg border border-dashed p-5 transition-colors",
                dragging ? "border-primary bg-brand-soft" : "border-border",
              )}
            >
              <input
                ref={inputRef}
                id="csv-file"
                type="file"
                accept=".csv,text/csv"
                className="sr-only"
                onChange={(e) => {
                  choose(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
              {file ? (
                <div className="flex flex-wrap items-center gap-3">
                  <span className="grid h-10 w-10 place-items-center rounded-md bg-muted text-muted-foreground">
                    <FileSpreadsheet className="h-5 w-5" aria-hidden />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-foreground" title={file.name}>
                      {file.name}
                    </p>
                    <p className="text-xs text-muted-foreground">{formatBytes(file.size)} · ready to check</p>
                  </div>
                  <Button type="button" variant="outline" size="sm" onClick={() => inputRef.current?.click()}>
                    Replace
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    aria-label="Remove file"
                    onClick={() => setFile(null)}
                  >
                    <X />
                  </Button>
                </div>
              ) : (
                <div className="text-center">
                  <Upload className="mx-auto h-6 w-6 text-muted-foreground" aria-hidden />
                  <p className="mt-2 text-sm text-foreground">Drop your CSV file here, or</p>
                  <Button type="button" variant="outline" size="sm" className="mt-2" onClick={() => inputRef.current?.click()}>
                    Choose file
                  </Button>
                  <p className="mt-2 text-xs text-muted-foreground">
                    Only .csv files. Save Excel or Google Sheets as CSV first.
                  </p>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted px-4 py-3">
              <p className="text-sm text-muted-foreground">
                Start from our template so the columns match.
              </p>
              <Button asChild variant="outline" size="sm">
                <a href={TEMPLATE_HREF} download>
                  <Download /> Download CSV template (.csv)
                </a>
              </Button>
            </div>

            <details className="rounded-lg border border-border px-4 py-3 text-sm">
              <summary className="cursor-pointer font-medium text-foreground">What&apos;s in the template?</summary>
              <p className="mt-2 text-muted-foreground">
                One header row and one sample property. Columns marked <span className="text-destructive">*</span> must be
                filled for a row to import. Rows with a property code you already have update that property.
              </p>
              <ul className="mt-2 grid gap-x-6 gap-y-1 sm:grid-cols-2">
                {columns.map((c) => (
                  <li key={c} className="min-w-0">
                    <code className="text-xs text-foreground">{c}</code>
                    {REQUIRED_COLUMNS.has(c) ? <span className="ml-0.5 text-destructive">*</span> : null}
                    <span className="text-muted-foreground"> {COLUMN_HELP[c] || ""}</span>
                  </li>
                ))}
              </ul>
            </details>
          </>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
              <span className="inline-flex items-center gap-1.5 text-foreground">
                <FileSpreadsheet className="h-4 w-4" aria-hidden /> {file?.name}
              </span>
              {brandName && brands.length > 1 ? <span>Brand: {brandName}</span> : null}
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Stat label="Rows in file" value={preview.total_rows} />
              <Stat label="Ready" value={ready - updates} tone="text-success" />
              <Stat label="Will update existing" value={updates} />
              <Stat label="Need fixing" value={bad} tone={bad ? "text-destructive" : undefined} />
            </div>
            {sampleOnly ? (
              <p className="text-xs text-muted-foreground">
                Showing the first {rows.length} of {preview.total_rows} rows. Every row is checked again when you import.
              </p>
            ) : null}
            <div className="max-h-72 overflow-auto rounded-lg border border-border">
              <table className="data-table">
                <thead>
                  <tr>
                    <th className="w-14">Row</th>
                    <th>Property</th>
                    <th>Price</th>
                    <th>Result</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => {
                    const v = r.values || {};
                    const tx = (v.transaction_type || "").toLowerCase();
                    return (
                      <tr key={r.row_index}>
                        <td className="tabular text-muted-foreground">{r.row_index + 1}</td>
                        <td className="max-w-[260px]">
                          <span className="block truncate text-foreground" title={v.property_title}>
                            {v.property_title || <span className="text-muted-foreground">No title</span>}
                          </span>
                          <span className="block truncate text-xs text-muted-foreground">
                            {[r.property_code, v.locality, v.city].filter(Boolean).join(" · ") || "—"}
                          </span>
                        </td>
                        <td className="tabular whitespace-nowrap">
                          {v.price && !Number.isNaN(Number(v.price)) ? listingPrice(v.price, tx === "rent" || tx === "lease" ? tx : "sell") : "—"}
                        </td>
                        <td className="text-sm">
                          {r.errors.length ? (
                            <span>
                              <Badge tone="danger">Needs fixing</Badge>{" "}
                              <span className="text-destructive">{r.errors.map(humanError).join("; ")}</span>
                            </span>
                          ) : r.duplicate_of ? (
                            <Badge tone="brand">Updates existing</Badge>
                          ) : (
                            <Badge tone="success">New</Badge>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {rows.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-6 text-center text-muted-foreground">
                        The file has no rows under the header.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
            {bad > 0 ? (
              <p className="text-sm text-muted-foreground">
                Rows that need fixing are skipped. The rest will be imported.
              </p>
            ) : null}
          </>
        )}

        {error ? (
          <p className="rounded-md bg-destructive-soft px-3 py-2 text-sm text-destructive" role="alert">
            {error}
          </p>
        ) : null}
      </DialogBody>
      <DialogFooter>
        {preview ? (
          <Button type="button" variant="ghost" onClick={startOver} disabled={pending !== null}>
            Choose another file
          </Button>
        ) : (
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
        )}
        {!preview ? (
          <Button type="button" disabled={!file || pending !== null} onClick={checkFile}>
            {pending === "preview" ? <Loader2 className="animate-spin" /> : null}
            Check file
          </Button>
        ) : (
          <Button type="button" disabled={!jobId || pending !== null || (!sampleOnly && ready === 0)} onClick={runImport}>
            {pending === "import" ? <Loader2 className="animate-spin" /> : null}
            {pending === "import"
              ? "Importing…"
              : sampleOnly
                ? `Import ${preview.total_rows} rows`
                : `Import ${ready} ${ready === 1 ? "property" : "properties"}`}
          </Button>
        )}
      </DialogFooter>
    </DialogContent>
  );
}

function Stat({ label, value, tone }: { label: string; value: number; tone?: string }) {
  return (
    <div className="rounded-lg border border-border p-3">
      <span className="block text-xs text-muted-foreground">{label}</span>
      <span className={cn("block text-2xl font-semibold tabular text-foreground", tone)}>{value}</span>
    </div>
  );
}

/** "city is required" → "City is missing". Unknown messages pass through. */
function humanError(e: string) {
  const m = /^(\w+) is required$/.exec(e);
  if (m) {
    const name = m[1].replace("property_", "").replace("transaction_type", "sell / rent").replaceAll("_", " ");
    return `${name.charAt(0).toUpperCase()}${name.slice(1)} is missing`;
  }
  if (e === "price must be a number") return "Price must be a number";
  return e;
}

function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}
