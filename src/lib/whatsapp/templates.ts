/**
 * Meta Graph WhatsApp message template sync + component builders.
 */
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { getWaCredentialsServerOnly } from "@/lib/whatsapp/cloud-api";
import type { WaTemplateComponent } from "@/lib/whatsapp/cloud-api";
import { logInfo, logWarn } from "@/lib/observability/logger";

export type MetaTemplateStatus = "approved" | "pending" | "rejected" | "draft";

function mapMetaStatus(raw: string | undefined): string {
  const s = (raw || "").toLowerCase();
  if (s === "approved" || s === "active") return "approved";
  if (s === "rejected" || s === "disabled") return "rejected";
  if (s === "pending" || s === "in_appeal" || s === "pending_deletion") return "pending";
  return "pending";
}

function bodyPreviewFromComponents(components: unknown): string {
  if (!Array.isArray(components)) return "";
  for (const c of components) {
    if (!c || typeof c !== "object") continue;
    const row = c as { type?: string; text?: string };
    if (String(row.type || "").toUpperCase() === "BODY" && row.text) {
      return String(row.text).slice(0, 500);
    }
  }
  return "";
}

/**
 * Build Graph template components from ordered body parameter strings
 * (and optional header text).
 */
export function buildTemplateComponents(input: {
  bodyParams?: string[];
  headerText?: string;
  headerImageLink?: string;
  buttonParams?: Array<{ index: number; text: string; subType?: string }>;
}): WaTemplateComponent[] {
  const components: WaTemplateComponent[] = [];
  if (input.headerImageLink?.trim()) {
    components.push({
      type: "header",
      parameters: [
        { type: "image", image: { link: input.headerImageLink.trim() } },
      ],
    });
  } else if (input.headerText?.trim()) {
    components.push({
      type: "header",
      parameters: [{ type: "text", text: input.headerText.trim() }],
    });
  }
  if (input.bodyParams?.length) {
    components.push({
      type: "body",
      parameters: input.bodyParams.map((text) => ({
        type: "text" as const,
        text: String(text ?? ""),
      })),
    });
  }
  for (const btn of input.buttonParams || []) {
    components.push({
      type: "button",
      sub_type: btn.subType || "quick_reply",
      index: btn.index,
      parameters: [{ type: "text", text: btn.text }],
    });
  }
  return components;
}

/** Normalize inbox `template_variables` (array or { body: string[] }) into body params. */
export function normalizeTemplateBodyParams(raw: unknown): string[] {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw.map((v) => String(v ?? ""));
  if (typeof raw === "object") {
    const obj = raw as { body?: unknown; params?: unknown; variables?: unknown };
    const list = obj.body ?? obj.params ?? obj.variables;
    if (Array.isArray(list)) return list.map((v) => String(v ?? ""));
  }
  return [];
}

type MetaComponent = {
  type?: string;
  format?: string;
  text?: string;
  example?: {
    body_text?: string[][];
    header_text?: string[];
    header_handle?: string[];
  };
  cards?: unknown[];
};

function asComponents(raw: unknown): MetaComponent[] {
  return Array.isArray(raw) ? (raw as MetaComponent[]) : [];
}

/** Count {{1}} / {{name}} placeholders in Meta body text. */
export function countBodyPlaceholders(text: string | null | undefined): number {
  if (!text) return 0;
  const positional = [...text.matchAll(/\{\{(\d+)\}\}/g)].map((m) => Number(m[1]));
  if (positional.length) return Math.max(...positional);
  const named = [...text.matchAll(/\{\{\s*([\w.]+)\s*\}\}/g)];
  return named.length;
}

export function extractBodyVariableLabels(text: string | null | undefined): string[] {
  if (!text) return [];
  const positional = [...text.matchAll(/\{\{(\d+)\}\}/g)].map((m) => m[1]!);
  if (positional.length) {
    const max = Math.max(...positional.map(Number));
    return Array.from({ length: max }, (_, i) => String(i + 1));
  }
  return [...text.matchAll(/\{\{\s*([\w.]+)\s*\}\}/g)].map((m) => m[1]!);
}

/**
 * Decide Graph `components` for an inbox template send from synced Meta components.
 * Refuses carousel / media structures the composer cannot satisfy (avoids Meta #132012).
 */
export function planWhatsAppTemplateSend(input: {
  components: unknown;
  bodyParams?: string[];
  headerImageLink?: string | null;
  customerName?: string | null;
  templateName?: string | null;
}): {
  ok: boolean;
  error?: string;
  code?: string;
  components: WaTemplateComponent[];
  bodyVarCount: number;
  kind: "static_text" | "body_vars" | "image_header" | "unsupported";
} {
  const rows = asComponents(input.components);
  const body = rows.find((c) => String(c.type || "").toUpperCase() === "BODY");
  const header = rows.find((c) => String(c.type || "").toUpperCase() === "HEADER");
  const nameHint = String(input.templateName || "").toLowerCase();
  const hasCarousel =
    /carousel|media_carousel/.test(nameHint) ||
    rows.some((c) => String(c.type || "").toUpperCase() === "CAROUSEL") ||
    Boolean(body?.cards?.length) ||
    rows.some((c) => Array.isArray(c.cards) && c.cards.length > 0);

  if (hasCarousel) {
    return {
      ok: false,
      code: "template_requires_carousel_media",
      error:
        "This Meta template is a media carousel. Inbox can only send text / simple variable templates (e.g. hello_world, plain text, order confirmation with variables).",
      components: [],
      bodyVarCount: 0,
      kind: "unsupported",
    };
  }

  const headerFormat = String(header?.format || "").toUpperCase();
  if (headerFormat === "VIDEO" || headerFormat === "DOCUMENT") {
    return {
      ok: false,
      code: "template_requires_media_header",
      error: `This template requires a ${headerFormat.toLowerCase()} header that inbox cannot attach yet. Use a text template instead.`,
      components: [],
      bodyVarCount: 0,
      kind: "unsupported",
    };
  }

  const bodyVarCount = countBodyPlaceholders(body?.text);
  const exampleBody = body?.example?.body_text?.[0] || [];
  const provided = (input.bodyParams || []).map((v) => String(v ?? "").trim());
  const bodyParams: string[] = [];
  for (let i = 0; i < bodyVarCount; i++) {
    const fromUser = provided[i];
    const fromExample = exampleBody[i] != null ? String(exampleBody[i]) : "";
    const fallback =
      i === 0 && input.customerName?.trim()
        ? input.customerName.trim()
        : i === 1
          ? `ORD-${Date.now().toString().slice(-6)}`
          : `value_${i + 1}`;
    bodyParams.push(fromUser || fromExample || fallback);
  }

  if (headerFormat === "IMAGE") {
    const link =
      input.headerImageLink?.trim() ||
      (Array.isArray(header?.example?.header_handle)
        ? "" // handles are not public HTTPS links — cannot reuse for send
        : "");
    if (!link) {
      return {
        ok: false,
        code: "template_requires_image_header",
        error:
          "This template needs an image header URL. Pick a text-only Meta template (hello_world / plain text) or send free-form text inside the 24-hour window.",
        components: [],
        bodyVarCount,
        kind: "unsupported",
      };
    }
    return {
      ok: true,
      components: buildTemplateComponents({
        bodyParams: bodyVarCount ? bodyParams : undefined,
        headerImageLink: link,
      }),
      bodyVarCount,
      kind: "image_header",
    };
  }

  if (headerFormat === "TEXT" && countBodyPlaceholders(header?.text) > 0) {
    const headerExample = header?.example?.header_text?.[0] || input.customerName || "there";
    return {
      ok: true,
      components: buildTemplateComponents({
        bodyParams: bodyVarCount ? bodyParams : undefined,
        headerText: String(headerExample),
      }),
      bodyVarCount,
      kind: bodyVarCount ? "body_vars" : "static_text",
    };
  }

  // Static body (hello_world / plain_text): omit components entirely.
  if (bodyVarCount === 0) {
    return {
      ok: true,
      components: [],
      bodyVarCount: 0,
      kind: "static_text",
    };
  }

  return {
    ok: true,
    components: buildTemplateComponents({ bodyParams }),
    bodyVarCount,
    kind: "body_vars",
  };
}

export async function syncWaTemplates(accountId: string): Promise<{
  ok: boolean;
  synced: number;
  error?: string;
}> {
  await ensureSeeded();
  const creds = await getWaCredentialsServerOnly(accountId);
  const wabaId = creds?.waba_id?.trim();
  const token = creds?.access_token?.trim();
  if (!wabaId || !token) {
    return { ok: false, synced: 0, error: "waba_or_token_missing" };
  }

  const version = process.env.WHATSAPP_GRAPH_VERSION?.trim() || "v21.0";
  let synced = 0;
  let url: string | null =
    `https://graph.facebook.com/${version}/${wabaId}/message_templates?limit=100`;

  try {
    while (url) {
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(30_000),
      });
      const json = (await res.json()) as {
        data?: Array<{
          id?: string;
          name?: string;
          language?: string;
          status?: string;
          category?: string;
          components?: unknown;
          rejected_reason?: string;
        }>;
        paging?: { next?: string };
        error?: { message?: string };
      };
      if (!res.ok) {
        const err = json.error?.message || `HTTP ${res.status}`;
        await sql(
          `update account_wa set last_wa_error=$2, updated_at=now() where account_id=$1`,
          [accountId, err.slice(0, 500)],
        );
        return { ok: false, synced, error: err };
      }

      for (const row of json.data || []) {
        const name = row.name?.trim();
        if (!name) continue;
        const language = (row.language || "en").trim() || "en";
        const status = mapMetaStatus(row.status);
        const category = (row.category || "utility").toLowerCase();
        const components = row.components ?? [];
        const preview = bodyPreviewFromComponents(components);
        const variableLabels = extractBodyVariableLabels(preview);
        await sql(
          `insert into wa_message_templates
             (account_id, name, language, category, status, body_preview, variables,
              meta_template_id, components, rejected_reason, synced_at, updated_at)
           values ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9::jsonb,$10,now(),now())
           on conflict (account_id, name, language) do update set
             category = excluded.category,
             status = excluded.status,
             body_preview = excluded.body_preview,
             variables = excluded.variables,
             meta_template_id = excluded.meta_template_id,
             components = excluded.components,
             rejected_reason = excluded.rejected_reason,
             synced_at = now(),
             updated_at = now()`,
          [
            accountId,
            name,
            language,
            category,
            status,
            preview || null,
            JSON.stringify(variableLabels),
            row.id || null,
            JSON.stringify(components),
            row.rejected_reason || null,
          ],
        );
        synced += 1;
      }
      url = json.paging?.next || null;
    }

    await sql(
      `update account_wa set templates_synced_at=now(), last_wa_error=null, updated_at=now()
       where account_id=$1`,
      [accountId],
    );
    logInfo("wa.templates_synced", { account_id: accountId, synced });
    return { ok: true, synced };
  } catch (e) {
    const err = e instanceof Error ? e.message : "sync_failed";
    logWarn("wa.templates_sync_failed", { account_id: accountId, error: err });
    await sql(
      `update account_wa set last_wa_error=$2, updated_at=now() where account_id=$1`,
      [accountId, err.slice(0, 500)],
    );
    return { ok: false, synced, error: err };
  }
}

/** Upsert templates from a fixture/Graph-shaped payload (tests). */
export async function upsertWaTemplatesFromGraphData(
  accountId: string,
  data: Array<Record<string, unknown>>,
) {
  await ensureSeeded();
  let synced = 0;
  for (const row of data) {
    const name = String(row.name || "").trim();
    if (!name) continue;
    const language = String(row.language || "en").trim() || "en";
    const status = mapMetaStatus(String(row.status || ""));
    const category = String(row.category || "utility").toLowerCase();
    const components = row.components ?? [];
    const preview = bodyPreviewFromComponents(components);
    await sql(
      `insert into wa_message_templates
         (account_id, name, language, category, status, body_preview, variables,
          meta_template_id, components, rejected_reason, synced_at, updated_at)
       values ($1,$2,$3,$4,$5,$6,'[]'::jsonb,$7,$8::jsonb,$9,now(),now())
       on conflict (account_id, name, language) do update set
         status = excluded.status,
         body_preview = excluded.body_preview,
         components = excluded.components,
         meta_template_id = excluded.meta_template_id,
         synced_at = now(),
         updated_at = now()`,
      [
        accountId,
        name,
        language,
        category,
        status,
        preview || null,
        row.id ? String(row.id) : null,
        JSON.stringify(components),
        row.rejected_reason ? String(row.rejected_reason) : null,
      ],
    );
    synced += 1;
  }
  return { synced };
}

export async function getTemplatesSyncedAt(accountId: string) {
  const row = await sqlOne<{ templates_synced_at: string | null }>(
    `select templates_synced_at from account_wa where account_id=$1`,
    [accountId],
  );
  return row?.templates_synced_at ?? null;
}
