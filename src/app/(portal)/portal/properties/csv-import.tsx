"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

type Preview = {
  total_rows: number;
  rows?: { row_index: number; errors: string[]; property_code?: string }[];
};

export function CsvImportPanel({
  brands,
}: {
  brands: { id: string; name: string; is_default: boolean }[];
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [brandId, setBrandId] = useState(brands.find((b) => b.is_default)?.id || brands[0]?.id || "");
  const [jobId, setJobId] = useState<string | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);

  function onFile(file: File | null) {
    if (!file) return;
    start(async () => {
      setError(null);
      setResult(null);
      const fd = new FormData();
      fd.append("file", file);
      if (brandId) fd.append("brand_id", brandId);
      const res = await fetch("/api/inventory/csv", { method: "POST", body: fd });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || (data.feature ? `Plan upgrade required` : "Upload failed"));
        return;
      }
      setJobId(data.job_id || null);
      setPreview(data.preview || null);
    });
  }

  function confirm() {
    if (!jobId) return;
    start(async () => {
      setError(null);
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
      const stats = data.stats || {};
      setResult(
        `Imported ${stats.created ?? 0} created, ${stats.updated ?? 0} updated, ${stats.skipped ?? 0} skipped, ${stats.failed ?? 0} failed.`,
      );
      setJobId(null);
      setPreview(null);
      router.refresh();
    });
  }

  return (
    <div className="space-y-3 rounded-lg border border-border bg-muted/30 p-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-foreground">CSV inventory import</p>
          <p className="text-xs text-muted-foreground">
            Upload up to hundreds of properties. Preview validates rows, then confirm writes the full
            file.
          </p>
        </div>
        <a
          href="/api/inventory/csv?action=template"
          className="text-xs font-medium text-brand-soft-foreground underline-offset-2 hover:underline"
        >
          Download template
        </a>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        {brands.length > 0 ? (
          <div className="space-y-1.5">
            <Label htmlFor="csv-brand">Brand</Label>
            <select
              id="csv-brand"
              value={brandId}
              onChange={(e) => setBrandId(e.target.value)}
              className="flex h-10 rounded-md border border-border bg-card px-3 text-sm"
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
        <div className="space-y-1.5">
          <Label htmlFor="csv-file">CSV file</Label>
          <input
            id="csv-file"
            type="file"
            accept=".csv,text/csv"
            disabled={pending}
            onChange={(e) => onFile(e.target.files?.[0] || null)}
            className="block w-full text-sm"
          />
        </div>
      </div>
      {preview ? (
        <div className="space-y-2 text-sm">
          <p>
            Preview: {preview.total_rows} rows ready
            {preview.total_rows > 50 ? " (showing first 50)" : ""}
            {preview.rows
              ? ` · ${preview.rows.filter((r) => r.errors.length).length} with errors in sample`
              : ""}
          </p>
          {preview.rows?.some((r) => r.errors.length) ? (
            <ul className="max-h-32 overflow-auto text-xs text-destructive">
              {preview.rows
                .filter((r) => r.errors.length)
                .slice(0, 8)
                .map((r) => (
                  <li key={r.row_index}>
                    Row {r.row_index + 1}: {r.errors.join("; ")}
                  </li>
                ))}
            </ul>
          ) : null}
          <Button disabled={pending || !jobId} onClick={confirm}>
            Confirm import
          </Button>
        </div>
      ) : null}
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {result ? <p className="text-sm text-muted-foreground">{result}</p> : null}
    </div>
  );
}
