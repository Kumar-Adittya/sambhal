import { NextResponse } from "next/server";
import { ensureSeeded, sqlOne } from "@/lib/db";
import { enforceRateLimit } from "@/lib/security/enforce-rate-limit";
import { logError, logInfo } from "@/lib/observability/logger";

export const runtime = "nodejs";

/**
 * Public "Book a demo" form on the marketing site.
 * POST /api/demo-requests  { name, phone?, email?, agency_name?, city?, source_path? }
 *
 * Responds 201 only after the row is stored. Without DATABASE_URL in
 * production the app runs on in-memory PGlite, which would lose the request,
 * so we refuse (503) instead of pretending it was saved.
 * Optional DEMO_REQUEST_WEBHOOK_URL gets a best-effort JSON notification.
 */

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function clean(value: unknown, max: number) {
  const s = typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
  return s.slice(0, max);
}

/** Accepts Indian mobiles with or without +91/0 and other international numbers (8–15 digits). */
function normalisePhone(raw: string) {
  if (!raw) return "";
  const hasPlus = raw.trim().startsWith("+");
  const digits = raw.replace(/\D/g, "");
  if (digits.length < 8 || digits.length > 15) return null;
  if (!hasPlus && digits.length === 10) return `+91${digits}`;
  if (!hasPlus && digits.length === 11 && digits.startsWith("0")) return `+91${digits.slice(1)}`;
  return `+${digits}`;
}

export async function POST(request: Request) {
  const limited = enforceRateLimit(request, "public_enquiry", "demo-request");
  if (limited) return limited;

  if (process.env.NODE_ENV === "production" && !process.env.DATABASE_URL?.trim()) {
    logError("demo_request.no_database", {});
    return NextResponse.json({ error: "not_configured" }, { status: 503 });
  }

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "invalid_json" }, { status: 400 });

  // Honeypot: real visitors never see or fill this field.
  if (clean(body.company_website, 200)) {
    return NextResponse.json({ error: "rejected" }, { status: 400 });
  }

  const name = clean(body.name, 120);
  const email = clean(body.email, 200).toLowerCase();
  const phoneRaw = clean(body.phone, 40);
  const phone = normalisePhone(phoneRaw);
  const agency = clean(body.agency_name, 160) || null;
  const city = clean(body.city, 80) || null;
  const sourcePath = clean(body.source_path, 200) || null;

  const fieldErrors: Record<string, string> = {};
  if (name.length < 2) fieldErrors.name = "Please enter your name.";
  if (phone === null) fieldErrors.phone = "Please enter a valid phone number.";
  if (email && !EMAIL_RE.test(email)) fieldErrors.email = "Please enter a valid email address.";
  if (!phone && !email && !fieldErrors.phone) fieldErrors.contact = "Add a phone number or an email address.";
  if (Object.keys(fieldErrors).length) {
    return NextResponse.json({ error: "invalid", fields: fieldErrors }, { status: 400 });
  }

  try {
    await ensureSeeded();
    const row = await sqlOne<{ id: string; created_at: string }>(
      `insert into demo_requests (name, phone, email, agency_name, city, source_path)
       values ($1,$2,$3,$4,$5,$6)
       returning id, created_at`,
      [name, phone || null, email || null, agency, city, sourcePath],
    );
    if (!row?.id) throw new Error("insert returned no row");
    logInfo("demo_request.created", { id: row.id });

    const hook = process.env.DEMO_REQUEST_WEBHOOK_URL?.trim();
    if (hook) {
      try {
        await fetch(hook, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            type: "demo_request",
            id: row.id,
            created_at: row.created_at,
            name,
            phone: phone || null,
            email: email || null,
            agency_name: agency,
            city,
          }),
          signal: AbortSignal.timeout(4000),
        });
      } catch (err) {
        logError("demo_request.webhook_failed", { error: err instanceof Error ? err.message : "unknown" });
      }
    }

    return NextResponse.json({ ok: true, id: row.id }, { status: 201 });
  } catch (err) {
    logError("demo_request.store_failed", { error: err instanceof Error ? err.message : "unknown" });
    return NextResponse.json({ error: "store_failed" }, { status: 500 });
  }
}
