/**
 * Small CSV helpers for lead import (RFC 4180 quoting, BOM, CRLF).
 * Pure module: used by the browser (sample + error download) and the server.
 */

import { CSV_COLUMNS } from "./lead-input";

export const MAX_IMPORT_ROWS = 2000;
export const MAX_IMPORT_BYTES = 2 * 1024 * 1024;

export function parseCsv(input: string): string[][] {
  const text = input.replace(/^﻿/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += ch;
      continue;
    }
    if (ch === '"' && field === "") quoted = true;
    else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += ch;
  }
  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  // Drop fully empty lines (common at the end of spreadsheet exports).
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

function escapeCell(value: unknown) {
  let v = value == null ? "" : String(value);
  // Stop spreadsheet apps treating a cell as a formula.
  if (/^[=+\-@]/.test(v) && !/^[+-]?\d[\d\s]*$/.test(v)) v = `'${v}`;
  return /[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

export function toCsv(rows: unknown[][]): string {
  return rows.map((r) => r.map(escapeCell).join(",")).join("\r\n") + "\r\n";
}

const HEADER_ALIASES: Record<string, string> = {
  full_name: "name",
  customer_name: "name",
  lead_name: "name",
  phone: "mobile",
  phone_number: "mobile",
  mobile_number: "mobile",
  contact_number: "mobile",
  whatsapp: "whatsapp_number",
  email_address: "email",
  property_type: "interested_type",
  type: "interested_type",
  location: "preferred_location",
  locality: "preferred_location",
  budget_from: "budget_min",
  min_budget: "budget_min",
  budget_up_to: "budget_max",
  budget: "budget_max",
  max_budget: "budget_max",
  looking_to: "intent",
  stage: "status",
  portal_lead_id: "external_lead_id",
  lead_id: "external_lead_id",
  agent: "agent_email",
  notes: "message",
  note: "message",
  agreed_to_be_contacted: "consent",
};

export function normalizeHeader(h: string): string {
  const key = h.trim().toLowerCase().replace(/\*/g, "").replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
  const known = new Set(CSV_COLUMNS.map((c) => c.key));
  if (known.has(key)) return key;
  return HEADER_ALIASES[key] ?? key;
}

export type HeaderCheck = {
  columns: string[];
  missingRequired: string[];
  unknown: string[];
  duplicated: string[];
};

export function checkHeaders(headerRow: string[]): HeaderCheck {
  const columns = headerRow.map(normalizeHeader);
  const known = new Set(CSV_COLUMNS.map((c) => c.key));
  const seen = new Set<string>();
  const duplicated: string[] = [];
  for (const c of columns) {
    if (c && seen.has(c)) duplicated.push(c);
    seen.add(c);
  }
  return {
    columns,
    missingRequired: CSV_COLUMNS.filter((c) => c.required && !seen.has(c.key)).map((c) => c.key),
    unknown: headerRow.filter((_, i) => columns[i] && !known.has(columns[i]!)),
    duplicated,
  };
}

export function sampleCsv(): string {
  const header = CSV_COLUMNS.map((c) => c.key);
  const rows = [
    ["Ravi Sharma", "+91 00000 10001", "ravi@example.com", "", "3 BHK flat", "Sector 54", "80 lakh", "1.2 cr", "buy", "new", "manual", "", "", "", "Wants a park-facing unit", "yes"],
    ["Priya Mehta", "910000010002", "", "", "Office space", "Golf Course Road", "", "2 cr", "lease", "contacted", "99acres", "99A-55821", "", "", "", "yes"],
  ];
  return toCsv([header, ...rows]);
}
