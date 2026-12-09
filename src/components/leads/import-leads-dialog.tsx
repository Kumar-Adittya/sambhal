"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { CheckCircle2, Download, FileUp, Loader2, Upload } from "lucide-react";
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
import { CSV_COLUMNS } from "@/lib/leads/lead-input";
import { MAX_IMPORT_BYTES, MAX_IMPORT_ROWS, sampleCsv, toCsv } from "@/lib/leads/csv";
import { cn } from "@/lib/utils";

type RowResult = {
  row: number;
  name: string;
  mobile: string;
  status: "valid" | "invalid" | "duplicate";
  errors: string[];
  duplicateOf?: { id: string; name: string; inFile?: boolean; reasons: string[] };
};
type Preview = {
  ok: boolean;
  fileError?: string;
  headers?: { missingRequired: string[]; unknown: string[]; duplicated: string[] };
  rows: RowResult[];
  summary: { total: number; valid: number; invalid: number; duplicate: number };
};
type Done = { imported: number; skippedInvalid: number; skippedDuplicates: number; importedDuplicates: number };

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadSampleCsv() {
  download("sambhaal-leads-sample.csv", sampleCsv());
}

export function ImportLeadsButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        <Upload /> Import CSV
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        {open ? <ImportFlow onClose={() => setOpen(false)} /> : null}
      </Dialog>
    </>
  );
}

function ImportFlow({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [csv, setCsv] = useState<string>("");
  const [consent, setConsent] = useState(false);
  const [includeDuplicates, setIncludeDuplicates] = useState(false);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [tab, setTab] = useState<"all" | "invalid" | "duplicate" | "valid">("all");
  const [pending, setPending] = useState<"preview" | "import" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<Done | null>(null);

  async function choose(file: File | undefined) {
    setError(null);
    setPreview(null);
    if (!file) return;
    if (!/\.csv$/i.test(file.name) && file.type !== "text/csv") {
      setError("Choose a .csv file. In Excel or Google Sheets use File → Download → CSV.");
      return;
    }
    if (file.size > MAX_IMPORT_BYTES) {
      setError("The file is too big. Keep it under 2 MB (about 2,000 leads).");
      return;
    }
    setFileName(file.name);
    setCsv(await file.text());
  }

  async function runPreview() {
    setPending("preview");
    setError(null);
    try {
      const res = await fetch("/api/leads/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "preview", csv, consent_confirmed: consent }),
      });
      const data = (await res.json().catch(() => null)) as (Preview & { error?: string }) | null;
      if (!data) throw new Error("bad");
      if (data.error && !data.rows) {
        setError(data.error);
        return;
      }
      setPreview(data);
      setTab(data.summary.invalid > 0 ? "invalid" : "all");
    } catch {
      setError("Couldn't check the file. Check your connection and try again.");
    } finally {
      setPending(null);
    }
  }

  async function runImport() {
    setPending("import");
    setError(null);
    try {
      const res = await fetch("/api/leads/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "commit",
          csv,
          consent_confirmed: consent,
          include_duplicates: includeDuplicates,
          file_name: fileName,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as Done & { ok?: boolean; error?: string; preview?: Preview };
      if (!res.ok || !data.ok) {
        // Nothing was saved: the import is all-or-nothing.
        setError(`${data.error || "Import failed"}. No leads were added.`);
        if (data.preview) setPreview(data.preview);
        return;
      }
      setDone(data);
      router.refresh();
    } catch {
      setError("Import didn't finish. No leads were added. Try again.");
    } finally {
      setPending(null);
    }
  }

  const rows = useMemo(
    () => (preview?.rows || []).filter((r) => tab === "all" || r.status === tab),
    [preview, tab],
  );
  const willImport = preview ? preview.summary.valid + (includeDuplicates ? preview.summary.duplicate : 0) : 0;
  const problemRows = (preview?.rows || []).filter((r) => r.status !== "valid");

  function downloadProblems() {
    download(
      `${(fileName || "leads").replace(/\.csv$/i, "")}-problems.csv`,
      toCsv([
        ["row", "name", "mobile", "result", "details"],
        ...problemRows.map((r) => [
          r.row,
          r.name,
          r.mobile,
          r.status === "invalid" ? "Not imported: needs fixing" : "Possible duplicate",
          r.status === "invalid"
            ? r.errors.join("; ")
            : `Matches ${r.duplicateOf?.name || "an existing lead"} (${(r.duplicateOf?.reasons || []).join(", ")})`,
        ]),
      ]),
    );
  }

  if (done) {
    return (
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Import finished</DialogTitle>
        </DialogHeader>
        <DialogBody className="space-y-3 text-sm">
          <p className="flex items-center gap-2 text-base font-medium">
            <CheckCircle2 className="h-5 w-5 text-success" /> {done.imported} {done.imported === 1 ? "lead" : "leads"} added
          </p>
          <ul className="space-y-1 text-muted-foreground">
            {done.importedDuplicates > 0 ? <li>{done.importedDuplicates} possible duplicates were added on purpose. You can merge them from each lead.</li> : null}
            {done.skippedDuplicates > 0 ? <li>{done.skippedDuplicates} possible duplicates were skipped.</li> : null}
            {done.skippedInvalid > 0 ? <li>{done.skippedInvalid} rows with problems were not added. Fix them in the file and import again.</li> : null}
          </ul>
          {problemRows.length > 0 ? (
            <Button variant="outline" size="sm" onClick={downloadProblems}>
              <Download /> Download skipped rows
            </Button>
          ) : null}
        </DialogBody>
        <DialogFooter>
          <Button onClick={onClose}>Done</Button>
        </DialogFooter>
      </DialogContent>
    );
  }

  return (
    <DialogContent wide>
      <DialogHeader>
        <DialogTitle>Import leads from CSV</DialogTitle>
        <DialogDescription>
          Nothing is saved until you press Import. Up to {MAX_IMPORT_ROWS.toLocaleString("en-IN")} leads per file.
        </DialogDescription>
      </DialogHeader>
      <DialogBody className="space-y-4">
        {!preview ? (
          <>
            <div className="rounded-lg border border-dashed border-border p-5 text-center">
              <FileUp className="mx-auto h-6 w-6 text-muted-foreground" aria-hidden />
              <p className="mt-2 text-sm">{fileName ? <b>{fileName}</b> : "Choose a CSV file from your computer"}</p>
              <input
                ref={inputRef}
                type="file"
                accept=".csv,text/csv"
                className="sr-only"
                id="lead-import-file"
                onChange={(e) => choose(e.target.files?.[0])}
              />
              <div className="mt-3 flex flex-wrap justify-center gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => inputRef.current?.click()}>
                  {fileName ? "Choose another file" : "Choose file"}
                </Button>
                <Button type="button" variant="ghost" size="sm" onClick={downloadSampleCsv}>
                  <Download /> Download sample CSV
                </Button>
              </div>
            </div>

            <details className="rounded-lg border border-border px-4 py-3 text-sm">
              <summary className="cursor-pointer font-medium">Which columns can the file have?</summary>
              <p className="mt-2 text-muted-foreground">
                Use the column names from the sample. Only <b>name</b> and <b>mobile</b> are required. Other columns can be left empty or removed.
              </p>
              <ul className="mt-2 grid gap-x-6 gap-y-1 sm:grid-cols-2">
                {CSV_COLUMNS.map((c) => (
                  <li key={c.key}>
                    <code className="text-xs">{c.key}</code>
                    {c.required ? <span className="ml-1 text-destructive">*</span> : null}
                    <span className="text-muted-foreground"> {c.help || c.label}</span>
                  </li>
                ))}
              </ul>
            </details>

            <label className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[var(--primary)]"
              />
              <span>
                Everyone in this file agreed to be contacted about properties
                <span className="block text-xs text-muted-foreground">
                  Needed for every lead. A <code>consent</code> column with yes / no overrides this for its row.
                </span>
              </span>
            </label>
          </>
        ) : (
          <>
            {preview.ok ? (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {(
                  [
                    ["all", "Rows in file", preview.summary.total, ""],
                    ["valid", "Ready to add", preview.summary.valid, "text-success"],
                    ["duplicate", "Possible duplicates", preview.summary.duplicate, "text-warning"],
                    ["invalid", "Need fixing", preview.summary.invalid, "text-destructive"],
                  ] as const
                ).map(([key, label, n, tone]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setTab(key)}
                    aria-pressed={tab === key}
                    className={cn(
                      "rounded-lg border p-3 text-left transition-colors hover:bg-accent",
                      tab === key ? "border-primary bg-brand-soft" : "border-border",
                    )}
                  >
                    <span className="block text-xs text-muted-foreground">{label}</span>
                    <span className={cn("block text-2xl font-semibold tabular", tone)}>{n}</span>
                  </button>
                ))}
              </div>
            ) : (
              <p className="rounded-md bg-destructive-soft px-3 py-2 text-sm text-destructive" role="alert">
                {preview.fileError} Fix the file and choose it again. Nothing was added.
              </p>
            )}

            {preview.headers && preview.headers.unknown.length > 0 ? (
              <p className="text-xs text-muted-foreground">
                These columns will be ignored: {preview.headers.unknown.join(", ")}
              </p>
            ) : null}

            {preview.ok ? (
              <div className="max-h-72 overflow-auto rounded-lg border border-border">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th className="w-14">Row</th>
                      <th>Name</th>
                      <th>Mobile</th>
                      <th>Result</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.row}>
                        <td className="tabular text-muted-foreground">{r.row}</td>
                        <td>{r.name || <span className="text-muted-foreground">—</span>}</td>
                        <td className="tabular">{r.mobile || <span className="text-muted-foreground">—</span>}</td>
                        <td className="text-sm">
                          {r.status === "valid" ? (
                            <Badge tone="success">Ready</Badge>
                          ) : r.status === "duplicate" ? (
                            <span>
                              <Badge tone="warning">Possible duplicate</Badge>{" "}
                              <span className="text-muted-foreground">
                                of{" "}
                                {r.duplicateOf?.id ? (
                                  <Link href={`/portal/leads/${r.duplicateOf.id}`} target="_blank" className="underline">
                                    {r.duplicateOf.name}
                                  </Link>
                                ) : (
                                  r.duplicateOf?.name
                                )}
                              </span>
                            </span>
                          ) : (
                            <span>
                              <Badge tone="danger">Needs fixing</Badge>{" "}
                              <span className="text-destructive">{r.errors.join("; ")}</span>
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                    {rows.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-6 text-center text-muted-foreground">
                          No rows here.
                        </td>
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              </div>
            ) : null}

            {preview.ok && preview.summary.duplicate > 0 ? (
              <label className="flex items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={includeDuplicates}
                  onChange={(e) => setIncludeDuplicates(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-[var(--primary)]"
                />
                <span>
                  Also add the {preview.summary.duplicate} possible duplicates
                  <span className="block text-xs text-muted-foreground">
                    Off by default. You can merge them later from each lead.
                  </span>
                </span>
              </label>
            ) : null}

            {preview.ok ? (
              <p className="text-sm text-muted-foreground">
                {willImport > 0 ? (
                  <>
                    <b className="text-foreground">{willImport}</b> {willImport === 1 ? "lead" : "leads"} will be added.{" "}
                  </>
                ) : (
                  <>No rows are ready to add. </>
                )}
                {preview.summary.invalid > 0
                  ? `${preview.summary.invalid} ${preview.summary.invalid === 1 ? "row needs" : "rows need"} fixing and will be skipped.`
                  : ""}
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
      <DialogFooter className="justify-between">
        <div>
          {preview && problemRows.length > 0 ? (
            <Button type="button" variant="ghost" size="sm" onClick={downloadProblems}>
              <Download /> Download problem rows
            </Button>
          ) : null}
        </div>
        <div className="flex gap-2">
          {preview ? (
            <Button type="button" variant="ghost" onClick={() => { setPreview(null); setDone(null); }}>
              Back
            </Button>
          ) : (
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
          )}
          {!preview ? (
            <Button type="button" disabled={!csv || pending !== null} onClick={runPreview}>
              {pending === "preview" ? <Loader2 className="animate-spin" /> : null}
              Check file
            </Button>
          ) : preview.ok ? (
            <Button type="button" disabled={willImport === 0 || pending !== null} onClick={runImport}>
              {pending === "import" ? <Loader2 className="animate-spin" /> : null}
              {pending === "import" ? "Importing…" : `Import ${willImport} ${willImport === 1 ? "lead" : "leads"}`}
            </Button>
          ) : null}
        </div>
      </DialogFooter>
    </DialogContent>
  );
}
