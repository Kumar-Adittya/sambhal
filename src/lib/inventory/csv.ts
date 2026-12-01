import Papa from "papaparse";
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { getDefaultBrand } from "@/lib/brands";

export const INVENTORY_CSV_COLUMNS = [
  "property_title",
  "property_type",
  "transaction_type",
  "category",
  "project",
  "price",
  "area",
  "area_unit",
  "bedrooms",
  "bathrooms",
  "furnishing",
  "floor",
  "locality",
  "city",
  "state",
  "pincode",
  "description",
  "amenities",
  "availability_status",
  "property_code",
] as const;

export type InventoryCsvColumn = (typeof INVENTORY_CSV_COLUMNS)[number];

export const INVENTORY_CSV_TEMPLATE = `${INVENTORY_CSV_COLUMNS.join(",")}
"3BHK in Koregaon Park","Apartment","Sell","residential","ABC Luxury Homes","12500000","1450","sqft","3","3","Semi-Furnished","7","Koregaon Park","Pune","Maharashtra","411001","Sea-facing living room","pool|gym|parking","available","ABC-001"
`;

export type MappedRow = {
  row_index: number;
  values: Record<string, string>;
  errors: string[];
  duplicate_of?: string;
  property_code?: string;
};

function normalizeHeader(h: string) {
  return h
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "_")
    .replace(/[^a-z0-9_]/g, "");
}

const HEADER_ALIASES: Record<string, InventoryCsvColumn> = {
  title: "property_title",
  property_title: "property_title",
  name: "property_title",
  type: "property_type",
  property_type: "property_type",
  listing_type: "transaction_type",
  transaction_type: "transaction_type",
  sale_rent: "transaction_type",
  residential_commercial: "category",
  category: "category",
  project: "project",
  project_name: "project",
  price: "price",
  area: "area",
  area_unit: "area_unit",
  bedrooms: "bedrooms",
  bhk: "bedrooms",
  bathrooms: "bathrooms",
  furnishing: "furnishing",
  floor: "floor",
  floor_no: "floor",
  locality: "locality",
  city: "city",
  state: "state",
  pincode: "pincode",
  pin: "pincode",
  description: "description",
  amenities: "amenities",
  availability: "availability_status",
  availability_status: "availability_status",
  property_code: "property_code",
  code: "property_code",
};

export function parseInventoryCsv(text: string) {
  const parsed = Papa.parse<Record<string, string>>(text, {
    header: true,
    skipEmptyLines: true,
    transformHeader: (h) => normalizeHeader(h),
  });
  return {
    errors: parsed.errors.map((e) => e.message),
    rows: parsed.data,
    fields: parsed.meta.fields || [],
  };
}

export function autoMapColumns(fields: string[]): Record<string, InventoryCsvColumn | ""> {
  const mapping: Record<string, InventoryCsvColumn | ""> = {};
  for (const f of fields) {
    mapping[f] = HEADER_ALIASES[normalizeHeader(f)] || "";
  }
  return mapping;
}

export function validateMappedRows(
  rows: Record<string, string>[],
  mapping: Record<string, InventoryCsvColumn | "">,
): MappedRow[] {
  const reverse: Partial<Record<InventoryCsvColumn, string>> = {};
  for (const [src, dest] of Object.entries(mapping)) {
    if (dest) reverse[dest] = src;
  }

  return rows.map((row, idx) => {
    const values: Record<string, string> = {};
    for (const col of INVENTORY_CSV_COLUMNS) {
      const src = reverse[col];
      values[col] = src ? String(row[src] ?? "").trim() : "";
    }
    const errors: string[] = [];
    if (!values.property_title) errors.push("property_title is required");
    if (!values.property_type) errors.push("property_type is required");
    if (!values.transaction_type) errors.push("transaction_type is required");
    if (!values.city) errors.push("city is required");
    if (!values.locality) errors.push("locality is required");
    if (!values.price || Number.isNaN(Number(values.price))) errors.push("price must be a number");
    const tx = values.transaction_type.toLowerCase();
    if (tx && !["sale", "sell", "buy", "rent", "lease"].includes(tx)) {
      errors.push("transaction_type must be Sale / Sell / Buy / Rent / Lease");
    }
    return {
      row_index: idx + 1,
      values,
      errors,
      property_code: values.property_code || undefined,
    };
  });
}

export async function createImportJob(input: {
  accountId: string;
  userId?: string | null;
  filename?: string;
  brandId?: string | null;
  projectId?: string | null;
  text: string;
}) {
  await ensureSeeded();
  const parsed = parseInventoryCsv(input.text);
  const mapping = autoMapColumns(parsed.fields);
  // Persist ALL rows so confirm can import 100+ listings (UI preview still capped).
  const allRows = validateMappedRows(parsed.rows, mapping);

  return sqlOne<{ id: string }>(
    `insert into inventory_import_jobs (
      account_id, brand_id, project_id, filename, status, column_mapping, raw_preview, stats, created_by
    ) values ($1,$2,$3,$4,'mapped',$5::jsonb,$6::jsonb,$7::jsonb,$8)
    returning id`,
    [
      input.accountId,
      input.brandId ?? null,
      input.projectId ?? null,
      input.filename || "inventory.csv",
      JSON.stringify(mapping),
      JSON.stringify(allRows),
      JSON.stringify({ total_rows: allRows.length, preview_rows: Math.min(50, allRows.length) }),
      input.userId ?? null,
    ],
  );
}

export async function previewImportJob(accountId: string, jobId: string) {
  await ensureSeeded();
  const job = await sqlOne<{
    id: string;
    column_mapping: Record<string, InventoryCsvColumn | "">;
    raw_preview: MappedRow[];
    status: string;
    stats: { total_rows?: number } | null;
  }>(`select id, column_mapping, raw_preview, status, stats from inventory_import_jobs where account_id=$1 and id=$2`, [
    accountId,
    jobId,
  ]);
  if (!job) return null;

  const codes = job.raw_preview.map((r) => r.property_code).filter(Boolean) as string[];
  const existing =
    codes.length > 0
      ? await sql<{ id: string; property_code: string }>(
          `select id, property_code from listings where account_id=$1 and property_code = any($2::text[])`,
          [accountId, codes],
        )
      : [];
  const byCode = Object.fromEntries(existing.map((e) => [e.property_code, e.id]));

  const withDupes = job.raw_preview.map((r) => ({
    ...r,
    duplicate_of: r.property_code ? byCode[r.property_code] : undefined,
  }));

  await sql(
    `update inventory_import_jobs set
       status='previewed',
       raw_preview=$3::jsonb,
       duplicate_report=$4::jsonb,
       validation_errors=$5::jsonb,
       stats=coalesce(stats,'{}'::jsonb) || $6::jsonb
     where account_id=$1 and id=$2`,
    [
      accountId,
      jobId,
      JSON.stringify(withDupes),
      JSON.stringify(withDupes.filter((r) => r.duplicate_of).slice(0, 100)),
      JSON.stringify(
        withDupes
          .flatMap((r) => r.errors.map((e) => ({ row: r.row_index, error: e })))
          .slice(0, 200),
      ),
      JSON.stringify({
        total_rows: withDupes.length,
        error_rows: withDupes.filter((r) => r.errors.length).length,
        duplicate_rows: withDupes.filter((r) => r.duplicate_of).length,
      }),
    ],
  );

  return {
    job_id: jobId,
    rows: withDupes.slice(0, 50),
    total_rows: withDupes.length,
    mapping: job.column_mapping,
  };
}

export async function confirmImportJob(
  accountId: string,
  jobId: string,
  opts?: { mode?: "create" | "update" | "upsert"; overwrite?: boolean },
) {
  await ensureSeeded();
  const job = await sqlOne<{
    id: string;
    brand_id: string | null;
    project_id: string | null;
    raw_preview: MappedRow[];
    mode: string;
    confirmed: boolean;
  }>(
    `select id, brand_id, project_id, raw_preview, mode, confirmed
     from inventory_import_jobs where account_id=$1 and id=$2`,
    [accountId, jobId],
  );
  if (!job) throw new Error("job_not_found");
  if (job.confirmed) throw new Error("already_imported");

  const mode = opts?.mode || (job.mode as "create" | "update" | "upsert") || "create";
  const overwrite = Boolean(opts?.overwrite);
  const brand = job.brand_id
    ? { id: job.brand_id }
    : await getDefaultBrand(accountId);

  const projects = await sql<{ id: string; name: string; slug: string }>(
    `select id, name, slug from projects where account_id=$1`,
    [accountId],
  );
  const projectByName = new Map(
    projects.flatMap((p) => [
      [p.name.toLowerCase(), p.id] as const,
      [p.slug.toLowerCase(), p.id] as const,
    ]),
  );

  let created = 0;
  let updated = 0;
  let skipped = 0;
  const errors: { row: number; error: string }[] = [];

  await sql(
    `update inventory_import_jobs set status='importing', mode=$3 where account_id=$1 and id=$2`,
    [accountId, jobId, mode],
  );

  for (const row of job.raw_preview) {
    if (row.errors.length) {
      skipped += 1;
      errors.push(...row.errors.map((e) => ({ row: row.row_index, error: e })));
      continue;
    }
    const v = row.values;
    const tx = v.transaction_type.toLowerCase();
    const listingType =
      tx === "rent" ? "rent" : tx === "lease" ? "lease" : tx === "buy" ? "buy" : "sell";
    const category = (v.category || "residential").toLowerCase().includes("commercial")
      ? "commercial"
      : "residential";
    const amenities = v.amenities
      ? v.amenities.split(/[|;,]/).map((a) => a.trim()).filter(Boolean)
      : [];
    const code =
      v.property_code ||
      `CSV-${Date.now().toString(36)}-${row.row_index}`.toUpperCase();
    const projectId =
      job.project_id ||
      (v.project ? projectByName.get(v.project.toLowerCase()) : undefined) ||
      null;

    const existing = await sqlOne<{ id: string; source: string }>(
      `select id, source from listings where account_id=$1 and property_code=$2`,
      [accountId, code],
    );

    if (existing) {
      if (mode === "create") {
        skipped += 1;
        errors.push({ row: row.row_index, error: `duplicate property_code ${code}` });
        continue;
      }
      // Never overwrite manual listings without explicit overwrite confirmation
      if (existing.source === "manual" && !overwrite) {
        skipped += 1;
        errors.push({
          row: row.row_index,
          error: `manual listing ${code} protected — confirm overwrite to update`,
        });
        continue;
      }
      if (mode === "update" || mode === "upsert") {
        await sql(
          `update listings set
             title=$3, property_type=$4, listing_type=$5, category=$6,
             price=$7, area=$8, area_unit=$9, bhk=$10, bathrooms=$11,
             furnishing=$12, floor_no=$13, locality=$14, city=$15, state=$16,
             pincode=$17, description=$18, amenities=$19, availability=$20,
             brand_id=$21, project_id=$22, source='csv', updated_at=now()
           where account_id=$1 and id=$2`,
          [
            accountId,
            existing.id,
            v.property_title,
            v.property_type,
            listingType,
            category,
            Number(v.price),
            v.area ? Number(v.area) : null,
            v.area_unit || "sqft",
            v.bedrooms ? Number(v.bedrooms) : null,
            v.bathrooms ? Number(v.bathrooms) : null,
            v.furnishing || null,
            v.floor || null,
            v.locality,
            v.city,
            v.state || null,
            v.pincode || null,
            v.description || null,
            amenities,
            v.availability_status || "available",
            brand?.id ?? null,
            projectId,
          ],
        );
        updated += 1;
      }
      continue;
    }

    if (mode === "update") {
      skipped += 1;
      errors.push({ row: row.row_index, error: `property_code ${code} not found for update` });
      continue;
    }

    await sql(
      `insert into listings (
         account_id, property_code, title, property_type, listing_type, category,
         price, area, area_unit, bhk, bathrooms, furnishing, floor_no,
         locality, city, state, pincode, description, amenities, availability,
         brand_id, project_id, source, active
       ) values (
         $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,'csv',true
       )`,
      [
        accountId,
        code,
        v.property_title,
        v.property_type,
        listingType,
        category,
        Number(v.price),
        v.area ? Number(v.area) : null,
        v.area_unit || "sqft",
        v.bedrooms ? Number(v.bedrooms) : null,
        v.bathrooms ? Number(v.bathrooms) : null,
        v.furnishing || null,
        v.floor || null,
        v.locality,
        v.city,
        v.state || null,
        v.pincode || null,
        v.description || null,
        amenities,
        v.availability_status || "available",
        brand?.id ?? null,
        projectId,
      ],
    );
    created += 1;
  }

  const stats = { created, updated, skipped, errors: errors.length };
  await sql(
    `update inventory_import_jobs set
       status=$3, confirmed=true, stats=$4::jsonb, validation_errors=$5::jsonb, finished_at=now()
     where account_id=$1 and id=$2`,
    [
      accountId,
      jobId,
      errors.length && created + updated === 0 ? "failed" : "completed",
      JSON.stringify(stats),
      JSON.stringify(errors),
    ],
  );

  return stats;
}

export async function exportInventoryCsv(
  accountId: string,
  opts?: { brandId?: string; projectId?: string; userId?: string | null },
) {
  await ensureSeeded();
  const params: unknown[] = [accountId];
  let where = "account_id=$1 and active=true";
  if (opts?.brandId) {
    params.push(opts.brandId);
    where += ` and brand_id=$${params.length}`;
  }
  if (opts?.projectId) {
    params.push(opts.projectId);
    where += ` and project_id=$${params.length}`;
  }

  const rows = await sql<{
    title: string;
    property_type: string;
    listing_type: string;
    category: string;
    price: number;
    area: number | null;
    area_unit: string | null;
    bhk: number | null;
    bathrooms: number | null;
    furnishing: string | null;
    floor_no: string | null;
    locality: string;
    city: string;
    state: string | null;
    pincode: string | null;
    description: string | null;
    amenities: string[] | null;
    availability: string;
    property_code: string;
    project_id: string | null;
  }>(
    `select title, property_type, listing_type, category, price, area, area_unit,
            bhk, bathrooms, furnishing, floor_no, locality, city, state, pincode,
            description, amenities, availability, property_code, project_id
     from listings where ${where} order by updated_at desc`,
    params,
  );

  const projectIds = [...new Set(rows.map((r) => r.project_id).filter(Boolean))] as string[];
  const projects =
    projectIds.length > 0
      ? await sql<{ id: string; name: string }>(
          `select id, name from projects where account_id=$1 and id = any($2::uuid[])`,
          [accountId, projectIds],
        )
      : [];
  const projectName = Object.fromEntries(projects.map((p) => [p.id, p.name]));

  const csvRows = rows.map((r) => ({
    property_title: r.title,
    property_type: r.property_type,
    transaction_type: r.listing_type,
    category: r.category,
    project: r.project_id ? projectName[r.project_id] || "" : "",
    price: r.price,
    area: r.area ?? "",
    area_unit: r.area_unit ?? "sqft",
    bedrooms: r.bhk ?? "",
    bathrooms: r.bathrooms ?? "",
    furnishing: r.furnishing ?? "",
    floor: r.floor_no ?? "",
    locality: r.locality,
    city: r.city,
    state: r.state ?? "",
    pincode: r.pincode ?? "",
    description: r.description ?? "",
    amenities: (r.amenities || []).join("|"),
    availability_status: r.availability,
    property_code: r.property_code,
  }));

  const csv = Papa.unparse(csvRows, { columns: [...INVENTORY_CSV_COLUMNS] });
  const filename = `inventory-export-${new Date().toISOString().slice(0, 10)}.csv`;
  await sql(
    `insert into inventory_export_jobs (account_id, brand_id, project_id, filename, filters, row_count, created_by)
     values ($1,$2,$3,$4,$5::jsonb,$6,$7)`,
    [
      accountId,
      opts?.brandId ?? null,
      opts?.projectId ?? null,
      filename,
      JSON.stringify({ brandId: opts?.brandId, projectId: opts?.projectId }),
      csvRows.length,
      opts?.userId ?? null,
    ],
  );

  return { csv, filename, row_count: csvRows.length };
}

export async function listImportHistory(accountId: string) {
  await ensureSeeded();
  return sql(
    `select id, filename, status, mode, stats, error_message, created_at, finished_at, confirmed
     from inventory_import_jobs where account_id=$1 order by created_at desc limit 50`,
    [accountId],
  );
}

export async function listExportHistory(accountId: string) {
  await ensureSeeded();
  return sql(
    `select id, filename, row_count, filters, created_at
     from inventory_export_jobs where account_id=$1 order by created_at desc limit 50`,
    [accountId],
  );
}
