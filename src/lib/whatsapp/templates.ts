import { waGraphVersion } from "@/lib/whatsapp/graph-version";
/**
 * Meta Graph WhatsApp message template sync + component builders.
 */
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { getWaCredentialsServerOnly } from "@/lib/whatsapp/cloud-api";
import type { WaTemplateComponent } from "@/lib/whatsapp/cloud-api";
import { logInfo, logWarn } from "@/lib/observability/logger";

export type MetaTemplateStatus =
  | "approved"
  | "pending"
  | "rejected"
  | "paused"
  | "disabled"
  | "draft";

/** Map Meta Graph status → local catalog status. Never fabricates approval. */
export function mapMetaStatus(raw: string | undefined): string {
  const s = (raw || "").toLowerCase();
  if (s === "approved" || s === "active") return "approved";
  if (s === "paused") return "paused";
  if (s === "disabled") return "disabled";
  if (s === "rejected") return "rejected";
  if (s === "pending" || s === "in_appeal" || s === "pending_deletion") return "pending";
  return "pending";
}

/** Templates that may be dispatched via Graph template send. */
export function isWaTemplateSendable(status: string | null | undefined): boolean {
  return (status || "").toLowerCase() === "approved";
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

export async function syncWaTemplates(
  accountId: string,
  opts?: { connectionId?: string | null },
): Promise<{
  ok: boolean;
  synced: number;
  error?: string;
}> {
  await ensureSeeded();
  const { resolveWaSendContext } = await import("@/lib/whatsapp/gateway");
  const ctx = await resolveWaSendContext({
    accountId,
    connectionId: opts?.connectionId,
  });
  if (ctx.blockReason === "suspended_by_admin" || ctx.blockReason === "reauth_required") {
    return { ok: false, synced: 0, error: ctx.blockReason };
  }
  const wabaId = ctx.wabaId?.trim();
  const token = ctx.accessToken?.trim();
  if (!wabaId || !token) {
    // Legacy fallback for tenants without multi-connection rows yet.
    const creds = await getWaCredentialsServerOnly(accountId);
    const legacyWaba = creds?.waba_id?.trim();
    const legacyToken = creds?.access_token?.trim();
    if (!legacyWaba || !legacyToken) {
      return { ok: false, synced: 0, error: "waba_or_token_missing" };
    }
    return syncWaTemplatesWithCreds(accountId, legacyWaba, legacyToken, ctx.connectionId);
  }
  return syncWaTemplatesWithCreds(accountId, wabaId, token, ctx.connectionId);
}

async function syncWaTemplatesWithCreds(
  accountId: string,
  wabaId: string,
  token: string,
  connectionId: string | null,
): Promise<{ ok: boolean; synced: number; error?: string }> {

  const version = waGraphVersion();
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
              meta_template_id, components, rejected_reason, connection_id, synced_at, updated_at)
           values ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9::jsonb,$10,$11::uuid,now(),now())
           on conflict (account_id, name, language) do update set
             category = excluded.category,
             status = excluded.status,
             body_preview = excluded.body_preview,
             variables = excluded.variables,
             meta_template_id = excluded.meta_template_id,
             components = excluded.components,
             rejected_reason = excluded.rejected_reason,
             connection_id = coalesce(excluded.connection_id, wa_message_templates.connection_id),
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
            connectionId,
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
  const row = await sqlOne<{ templates_synced_at: string | Date | null }>(
    `select templates_synced_at from account_wa where account_id=$1`,
    [accountId],
  );
  const value = row?.templates_synced_at;
  if (value == null) return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value.toISOString();
  }
  const d = new Date(String(value));
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export type CampaignWaTemplateResolution =
  | {
      ok: true;
      name: string;
      language: string;
      status: string;
      category: string | null;
      components: unknown;
      bodyPreview: string | null;
      connectionId: string | null;
      phoneNumberId: string | null;
    }
  | {
      ok: false;
      error:
        | "meta_template_not_mapped"
        | "meta_template_not_found"
        | "meta_template_not_approved"
        | "meta_template_rejected"
        | "meta_template_paused"
        | "meta_template_disabled";
      status?: string;
    };

/**
 * Resolve a marketing campaign to an approved Meta template from wa_message_templates.
 * Prefers explicit campaign meta_* columns, then campaign_message_templates mapping.
 * Never fabricates approval status.
 */
export async function resolveCampaignWaTemplate(input: {
  accountId: string;
  campaignId: string;
}): Promise<CampaignWaTemplateResolution> {
  await ensureSeeded();
  const campaign = await sqlOne<{
    template_id: string | null;
    meta_template_name: string | null;
    meta_template_language: string | null;
    wa_connection_id: string | null;
    wa_phone_number_id: string | null;
  }>(
    `select template_id, meta_template_name, meta_template_language,
            wa_connection_id, wa_phone_number_id
     from marketing_campaigns where id=$1 and account_id=$2`,
    [input.campaignId, input.accountId],
  );
  if (!campaign) {
    return { ok: false, error: "meta_template_not_mapped" };
  }

  let name = campaign.meta_template_name?.trim() || "";
  let language = (campaign.meta_template_language || "en").trim() || "en";
  let connectionId = campaign.wa_connection_id;
  const phoneNumberId = campaign.wa_phone_number_id;

  if (!name && campaign.template_id) {
    const cmt = await sqlOne<{
      meta_template_name: string | null;
      meta_template_language: string | null;
      wa_connection_id: string | null;
      name: string | null;
    }>(
      `select meta_template_name, meta_template_language, wa_connection_id, name
       from campaign_message_templates
       where id=$1 and account_id=$2 and active=true`,
      [campaign.template_id, input.accountId],
    );
    name = cmt?.meta_template_name?.trim() || "";
    language = (cmt?.meta_template_language || language).trim() || "en";
    connectionId = connectionId || cmt?.wa_connection_id || null;
    // Legacy bridge: if internal template name matches a synced Meta name, allow it.
    if (!name && cmt?.name?.trim()) {
      name = cmt.name.trim();
    }
  }

  if (!name) {
    return { ok: false, error: "meta_template_not_mapped" };
  }

  const tpl = await sqlOne<{
    name: string;
    language: string;
    status: string;
    category: string | null;
    components: unknown;
    body_preview: string | null;
    connection_id: string | null;
  }>(
    `select name, language, status, category, components, body_preview, connection_id
     from wa_message_templates
     where account_id=$1 and name=$2 and language=$3
     limit 1`,
    [input.accountId, name, language],
  );

  if (!tpl) {
    // Try any language for this name if exact language miss.
    const anyLang = await sqlOne<{
      name: string;
      language: string;
      status: string;
      category: string | null;
      components: unknown;
      body_preview: string | null;
      connection_id: string | null;
    }>(
      `select name, language, status, category, components, body_preview, connection_id
       from wa_message_templates
       where account_id=$1 and name=$2
       order by case when status='approved' then 0 else 1 end, updated_at desc
       limit 1`,
      [input.accountId, name],
    );
    if (!anyLang) {
      return { ok: false, error: "meta_template_not_found" };
    }
    return finalizeCampaignTemplate(anyLang, connectionId, phoneNumberId);
  }

  return finalizeCampaignTemplate(tpl, connectionId, phoneNumberId);
}

function finalizeCampaignTemplate(
  tpl: {
    name: string;
    language: string;
    status: string;
    category: string | null;
    components: unknown;
    body_preview: string | null;
    connection_id: string | null;
  },
  connectionId: string | null,
  phoneNumberId: string | null,
): CampaignWaTemplateResolution {
  const status = (tpl.status || "").toLowerCase();
  if (status === "rejected") {
    return { ok: false, error: "meta_template_rejected", status };
  }
  if (status === "paused") {
    return { ok: false, error: "meta_template_paused", status };
  }
  if (status === "disabled") {
    return { ok: false, error: "meta_template_disabled", status };
  }
  if (!isWaTemplateSendable(status)) {
    return { ok: false, error: "meta_template_not_approved", status };
  }
  return {
    ok: true,
    name: tpl.name,
    language: tpl.language,
    status: tpl.status,
    category: tpl.category,
    components: tpl.components,
    bodyPreview: tpl.body_preview,
    connectionId: connectionId || tpl.connection_id || null,
    phoneNumberId,
  };
}

/** List tenant Meta templates (no secrets). */
export async function listWaMessageTemplates(accountId: string, opts?: {
  status?: string;
  limit?: number;
  includeComponents?: boolean;
}) {
  await ensureSeeded();
  const limit = Math.min(200, Math.max(1, opts?.limit ?? 100));
  const cols = opts?.includeComponents
    ? `id, name, language, category, status, body_preview, components, synced_at::text`
    : `id, name, language, category, status, body_preview, synced_at::text`;
  if (opts?.status) {
    return sql<{
      id: string;
      name: string;
      language: string;
      category: string | null;
      status: string;
      body_preview: string | null;
      components?: unknown;
      synced_at: string | null;
    }>(
      `select ${cols}
       from wa_message_templates
       where account_id=$1 and status=$2
       order by name, language
       limit $3`,
      [accountId, opts.status, limit],
    );
  }
  return sql<{
    id: string;
    name: string;
    language: string;
    category: string | null;
    status: string;
    body_preview: string | null;
    components?: unknown;
    synced_at: string | null;
  }>(
    `select ${cols}
     from wa_message_templates
     where account_id=$1
     order by name, language
     limit $2`,
    [accountId, limit],
  );
}

/**
 * Approved Meta templates that campaign blast can send without media headers.
 * Filters out image/video/document/carousel templates that need assets campaigns cannot attach.
 */
export async function listCampaignSendableWaTemplates(accountId: string, limit = 200) {
  const rows = await listWaMessageTemplates(accountId, {
    limit,
    includeComponents: true,
  });
  return rows
    .filter((row) => String(row.status || "").toLowerCase() === "approved")
    .filter((row) => {
      const plan = planWhatsAppTemplateSend({
        components: row.components,
        templateName: row.name,
        bodyParams: ["there"],
        customerName: "there",
      });
      return plan.ok && plan.kind !== "unsupported";
    })
    // eslint-disable-next-line @typescript-eslint/no-unused-vars -- drop components from the result
    .map(({ components: _components, ...rest }) => rest);
}
