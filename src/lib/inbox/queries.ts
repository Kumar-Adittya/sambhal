import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { randomBytes } from "node:crypto";

export type ConversationListRow = {
  id: string;
  wa_id: string;
  customer_name: string | null;
  status: string;
  inbox_status: string | null;
  unread_count: number;
  human_takeover_until: string | null;
  last_message_at: string | null;
  assigned_to_user_id: string | null;
  lead_id: string | null;
  labels: string[] | null;
  follow_up_required: boolean;
  property_context_id: string | null;
  created_at?: string;
  preview_body?: string | null;
};

export type ConversationCounts = {
  all: number;
  mine: number;
  unassigned: number;
  unread: number;
};

function clampLimit(n: number | undefined, fallback = 30, max = 100) {
  const v = Number(n);
  if (!Number.isFinite(v) || v <= 0) return fallback;
  return Math.min(Math.floor(v), max);
}

export async function getConversationCounts(
  accountId: string,
  userId: string,
): Promise<ConversationCounts> {
  await ensureSeeded();
  const row = await sqlOne<{
    total_all: number;
    mine: number;
    unassigned: number;
    unread: number;
  }>(
    `select
       count(*)::int as total_all,
       coalesce(sum(case when assigned_to_user_id = $2::uuid then 1 else 0 end),0)::int as mine,
       coalesce(sum(case when assigned_to_user_id is null then 1 else 0 end),0)::int as unassigned,
       coalesce(sum(case when unread_count > 0 then 1 else 0 end),0)::int as unread
     from conversations where account_id=$1`,
    [accountId, userId],
  );
  return {
    all: row?.total_all ?? 0,
    mine: row?.mine ?? 0,
    unassigned: row?.unassigned ?? 0,
    unread: row?.unread ?? 0,
  };
}

export async function searchConversations(
  accountId: string,
  opts: {
    q?: string;
    filter?: string;
    status?: string;
    userId: string;
    limit?: number;
    offset?: number;
  },
) {
  await ensureSeeded();
  const limit = clampLimit(opts.limit, 30);
  const offset = Math.max(0, Number(opts.offset) || 0);
  const filter = opts.filter || "all";
  const status = opts.status || "all";
  const q = (opts.q || "").trim().toLowerCase();

  const params: unknown[] = [accountId];
  const where: string[] = ["c.account_id = $1"];

  if (filter === "mine") {
    params.push(opts.userId);
    where.push(`c.assigned_to_user_id = $${params.length}::uuid`);
  } else if (filter === "unassigned") {
    where.push("c.assigned_to_user_id is null");
  } else if (filter === "unread") {
    where.push("c.unread_count > 0");
  } else if (filter === "follow_up") {
    where.push("c.follow_up_required = true");
  }

  if (status !== "all") {
    params.push(status);
    where.push(
      `(coalesce(c.inbox_status, case when c.status in ('human','bot') then 'open' else c.status end) = $${params.length} or c.status = $${params.length})`,
    );
  }

  if (q) {
    params.push(`%${q}%`);
    const p = params.length;
    where.push(
      `(lower(coalesce(c.customer_name,'')) like $${p} or lower(coalesce(c.wa_id,'')) like $${p})`,
    );
  }

  params.push(limit);
  const limitIdx = params.length;
  params.push(offset);
  const offsetIdx = params.length;

  const rows = await sql<ConversationListRow>(
    `select c.id, c.wa_id, c.customer_name, c.status, c.inbox_status, c.unread_count,
            c.human_takeover_until, c.last_message_at, c.assigned_to_user_id, c.lead_id,
            c.labels, c.follow_up_required, c.property_context_id, c.created_at,
            (
              select m.body from conversation_messages m
              where m.account_id=c.account_id and m.conversation_id=c.id
                and m.direction <> 'note'
              order by m.created_at desc limit 1
            ) as preview_body
     from conversations c
     where ${where.join(" and ")}
     order by coalesce(c.last_message_at, c.created_at) desc
     limit $${limitIdx} offset $${offsetIdx}`,
    params,
  );

  const countParams = params.slice(0, params.length - 2);
  const totalRow = await sqlOne<{ c: number }>(
    `select count(*)::int as c from conversations c where ${where.join(" and ")}`,
    countParams,
  );

  const counts = await getConversationCounts(accountId, opts.userId);
  const total = totalRow?.c ?? rows.length;
  const nextOffset = offset + rows.length < total ? offset + rows.length : null;

  return { rows, total, nextOffset, counts, limit, offset };
}

export async function getConversationMessagesPage(
  accountId: string,
  conversationId: string,
  opts: { before?: string | null; limit?: number } = {},
) {
  await ensureSeeded();
  const limit = clampLimit(opts.limit, 50, 200);
  const params: unknown[] = [accountId, conversationId];
  let beforeClause = "";
  if (opts.before) {
    params.push(opts.before);
    beforeClause = `and created_at < $${params.length}::timestamptz`;
  }
  params.push(limit + 1);
  const rows = await sql<{
    id: string;
    direction: string;
    body: string;
    is_automated: boolean;
    created_at: string;
    delivery_status: string | null;
    error_message: string | null;
    attachment_url: string | null;
    attachment_type: string | null;
    provider_message_id: string | null;
    created_by_user_id: string | null;
    author_name: string | null;
  }>(
    `select m.id, m.direction, m.body, m.is_automated, m.created_at,
            m.delivery_status, m.error_message, m.attachment_url, m.attachment_type,
            m.provider_message_id, m.created_by_user_id, u.name as author_name
     from conversation_messages m
     left join portal_users u on u.id = m.created_by_user_id and u.account_id = m.account_id
     where m.account_id=$1 and m.conversation_id=$2
       ${beforeClause}
     order by m.created_at desc
     limit $${params.length}`,
    params,
  );

  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  page.reverse();
  const nextBefore = hasMore && page.length ? page[0]!.created_at : null;
  return { messages: page, hasMore, nextBefore };
}

export async function searchBrochures(
  accountId: string,
  opts: {
    q?: string;
    propertyType?: string;
    location?: string;
    projectId?: string;
    bhk?: string;
    priceMin?: number | null;
    priceMax?: number | null;
    availability?: string;
    limit?: number;
    offset?: number;
  },
) {
  await ensureSeeded();
  const limit = clampLimit(opts.limit, 20);
  const offset = Math.max(0, Number(opts.offset) || 0);
  const params: unknown[] = [accountId];
  const where: string[] = ["b.account_id = $1"];

  const q = (opts.q || "").trim().toLowerCase();
  if (q) {
    params.push(`%${q}%`);
    const p = params.length;
    where.push(`(
      lower(coalesce(l.title,'')) like $${p}
      or lower(coalesce(l.property_code,'')) like $${p}
      or lower(coalesce(l.locality,'')) like $${p}
      or lower(coalesce(l.city,'')) like $${p}
      or lower(coalesce(p.name,'')) like $${p}
      or lower(coalesce(br.name,'')) like $${p}
      or lower(b.id::text) like $${p}
      or lower(l.id::text) like $${p}
    )`);
  }

  if (opts.propertyType && opts.propertyType !== "all") {
    params.push(opts.propertyType);
    where.push(`l.property_type = $${params.length}`);
  }
  if (opts.location) {
    params.push(`%${opts.location.toLowerCase()}%`);
    const p = params.length;
    where.push(`(lower(coalesce(l.locality,'')) like $${p} or lower(coalesce(l.city,'')) like $${p})`);
  }
  if (opts.projectId) {
    params.push(opts.projectId);
    where.push(`l.project_id = $${params.length}::uuid`);
  }
  if (opts.bhk) {
    params.push(Number(opts.bhk));
    where.push(`l.bhk = $${params.length}`);
  }
  if (opts.priceMin != null && Number.isFinite(opts.priceMin)) {
    params.push(opts.priceMin);
    where.push(`l.price >= $${params.length}`);
  }
  if (opts.priceMax != null && Number.isFinite(opts.priceMax)) {
    params.push(opts.priceMax);
    where.push(`l.price <= $${params.length}`);
  }
  if (opts.availability && opts.availability !== "all") {
    params.push(opts.availability);
    where.push(`l.availability = $${params.length}`);
  }

  params.push(limit);
  const limitIdx = params.length;
  params.push(offset);
  const offsetIdx = params.length;

  const rows = await sql<{
    id: string;
    public_token: string;
    listing_id: string;
    listing_title: string | null;
    locality: string | null;
    city: string | null;
    property_type: string | null;
    area: number | null;
    price: number | null;
    bhk: number | null;
    availability: string | null;
    project_name: string | null;
    brand_name: string | null;
    property_code: string | null;
    generated_at: string | null;
    pdf_url: string | null;
  }>(
    `select b.id, b.public_token, b.listing_id, b.generated_at, b.pdf_url,
            l.title as listing_title, l.locality, l.city, l.property_type, l.area, l.price,
            l.bhk, l.availability, l.property_code,
            p.name as project_name, br.name as brand_name
     from brochures b
     join listings l on l.id = b.listing_id and l.account_id = b.account_id
     left join projects p on p.id = l.project_id and p.account_id = b.account_id
     left join brands br on br.id = coalesce(l.brand_id, p.brand_id) and br.account_id = b.account_id
     where ${where.join(" and ")}
     order by b.generated_at desc
     limit $${limitIdx} offset $${offsetIdx}`,
    params,
  );

  const countParams = params.slice(0, params.length - 2);
  const totalRow = await sqlOne<{ c: number }>(
    `select count(*)::int as c
     from brochures b
     join listings l on l.id = b.listing_id and l.account_id = b.account_id
     left join projects p on p.id = l.project_id and p.account_id = b.account_id
     left join brands br on br.id = coalesce(l.brand_id, p.brand_id) and br.account_id = b.account_id
     where ${where.join(" and ")}`,
    countParams,
  );

  const total = totalRow?.c ?? rows.length;
  return {
    rows,
    total,
    nextOffset: offset + rows.length < total ? offset + rows.length : null,
    limit,
    offset,
  };
}

export async function searchQuotations(
  accountId: string,
  opts: {
    q?: string;
    status?: string;
    dateFrom?: string;
    dateTo?: string;
    amountMin?: number | null;
    amountMax?: number | null;
    limit?: number;
    offset?: number;
  },
) {
  await ensureSeeded();
  const limit = clampLimit(opts.limit, 20);
  const offset = Math.max(0, Number(opts.offset) || 0);
  const params: unknown[] = [accountId];
  const where: string[] = ["q.account_id = $1"];

  const needle = (opts.q || "").trim().toLowerCase();
  if (needle) {
    params.push(`%${needle}%`);
    const p = params.length;
    where.push(`(
      lower(coalesce(q.quotation_number,'')) like $${p}
      or lower(coalesce(q.recipient_name,'')) like $${p}
      or lower(coalesce(ld.name,'')) like $${p}
      or lower(coalesce(l.title,'')) like $${p}
      or lower(coalesce(l.locality,'')) like $${p}
      or lower(coalesce(l.city,'')) like $${p}
      or lower(coalesce(p.name,'')) like $${p}
      or lower(q.id::text) like $${p}
    )`);
  }

  if (opts.status && opts.status !== "all") {
    params.push(opts.status);
    where.push(`q.status = $${params.length}`);
  }
  if (opts.dateFrom) {
    params.push(opts.dateFrom);
    where.push(`q.created_at >= $${params.length}::timestamptz`);
  }
  if (opts.dateTo) {
    params.push(opts.dateTo);
    where.push(`q.created_at <= $${params.length}::timestamptz`);
  }
  if (opts.amountMin != null && Number.isFinite(opts.amountMin)) {
    params.push(opts.amountMin);
    where.push(`q.total >= $${params.length}`);
  }
  if (opts.amountMax != null && Number.isFinite(opts.amountMax)) {
    params.push(opts.amountMax);
    where.push(`q.total <= $${params.length}`);
  }

  params.push(limit);
  const limitIdx = params.length;
  params.push(offset);
  const offsetIdx = params.length;

  const rows = await sql<{
    id: string;
    quotation_number: string;
    total: number;
    status: string;
    created_at: string;
    listing_title: string | null;
    locality: string | null;
    city: string | null;
    project_name: string | null;
    customer_name: string | null;
    view_token: string | null;
    pdf_url: string | null;
  }>(
    `select q.id, q.quotation_number, q.total, q.status, q.created_at, q.view_token, q.pdf_url,
            l.title as listing_title, l.locality, l.city,
            p.name as project_name,
            coalesce(q.recipient_name, ld.name) as customer_name
     from quotations q
     left join listings l on l.id = q.listing_id and l.account_id = q.account_id
     left join projects p on p.id = l.project_id and p.account_id = q.account_id
     left join leads ld on ld.id = q.lead_id and ld.account_id = q.account_id
     where ${where.join(" and ")}
     order by q.created_at desc
     limit $${limitIdx} offset $${offsetIdx}`,
    params,
  );

  const countParams = params.slice(0, params.length - 2);
  const totalRow = await sqlOne<{ c: number }>(
    `select count(*)::int as c
     from quotations q
     left join listings l on l.id = q.listing_id and l.account_id = q.account_id
     left join projects p on p.id = l.project_id and p.account_id = q.account_id
     left join leads ld on ld.id = q.lead_id and ld.account_id = q.account_id
     where ${where.join(" and ")}`,
    countParams,
  );

  const total = totalRow?.c ?? rows.length;
  return {
    rows,
    total,
    nextOffset: offset + rows.length < total ? offset + rows.length : null,
    limit,
    offset,
  };
}

export async function listInboxTemplates(accountId: string) {
  await ensureSeeded();
  const { planWhatsAppTemplateSend } = await import("@/lib/whatsapp/templates");
  const [wa, quick] = await Promise.all([
    sql<{
      id: string;
      title: string;
      body: string;
      category: string | null;
      status: string;
      source: string;
      variables: unknown;
      language: string | null;
      components: unknown;
    }>(
      `select id, name as title, coalesce(body_preview,'') as body, category, status,
              'wa_template' as source, variables, language, components
       from wa_message_templates
       where account_id=$1 and status in ('approved','demo')
       order by name, language`,
      [accountId],
    ),
    sql<{
      id: string;
      title: string;
      body: string;
      category: string | null;
      status: string;
      source: string;
      variables: unknown;
      language: string | null;
    }>(
      `select id, title, body, null::text as category, 'local' as status,
              'quick_reply' as source, '[]'::jsonb as variables, null::text as language
       from quick_replies where account_id=$1 order by title`,
      [accountId],
    ),
  ]);
  const waEnriched = wa.map((t) => {
    const plan = planWhatsAppTemplateSend({
      components: t.components,
      bodyParams: [],
      templateName: t.title,
    });
    return {
      id: t.id,
      title: t.title,
      body: t.body,
      category: t.category,
      status: t.status,
      source: t.source,
      variables: t.variables,
      language: t.language,
      inbox_sendable: plan.ok,
      inbox_send_error: plan.ok ? null : plan.error || plan.code || "unsupported",
      template_kind: plan.kind,
    };
  });
  return [
    ...waEnriched,
    ...quick.map((t) => ({
      ...t,
      inbox_sendable: true,
      inbox_send_error: null as string | null,
      template_kind: "quick_reply" as const,
    })),
  ];
}

export async function assertBrochuresOwned(accountId: string, ids: string[]) {
  if (!ids.length) return [] as string[];
  const rows = await sql<{ id: string }>(
    `select id from brochures where account_id=$1 and id = any($2::uuid[])`,
    [accountId, ids],
  );
  return rows.map((r) => r.id);
}

export async function assertQuotationsOwned(accountId: string, ids: string[]) {
  if (!ids.length) return [] as string[];
  const rows = await sql<{ id: string }>(
    `select id from quotations where account_id=$1 and id = any($2::uuid[])`,
    [accountId, ids],
  );
  return rows.map((r) => r.id);
}

export async function storeInboxAttachment(input: {
  accountId: string;
  userId: string;
  fileName: string;
  mimeType: string;
  buffer: Buffer;
}) {
  await ensureSeeded();
  const token = randomBytes(24).toString("hex");
  const { putTenantObject, resolveStorageDriver } = await import("@/lib/storage/object-store");
  const driver = resolveStorageDriver();

  let storageKey: string | null = null;
  let contentBase64: string | null = null;
  let storageDriver: string | null = driver;

  if (driver === "db_legacy") {
    contentBase64 = input.buffer.toString("base64");
  } else {
    const stored = await putTenantObject({
      accountId: input.accountId,
      purpose: "inbox",
      fileName: input.fileName,
      contentType: input.mimeType,
      body: input.buffer,
      driver,
    });
    storageKey = stored.key;
    storageDriver = stored.driver;
  }

  const row = await sqlOne<{ id: string; token: string }>(
    `insert into inbox_attachments
       (account_id, token, file_name, mime_type, byte_size, content_base64,
        storage_driver, storage_key, created_by_user_id)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9)
     returning id, token`,
    [
      input.accountId,
      token,
      input.fileName.slice(0, 180),
      input.mimeType,
      input.buffer.byteLength,
      contentBase64,
      storageDriver,
      storageKey,
      input.userId,
    ],
  );
  return row!;
}

export async function getInboxAttachmentByToken(accountId: string, token: string) {
  await ensureSeeded();
  return sqlOne<{
    id: string;
    token: string;
    file_name: string;
    mime_type: string;
    byte_size: number;
    content_base64: string | null;
    storage_driver: string | null;
    storage_key: string | null;
  }>(
    `select id, token, file_name, mime_type, byte_size, content_base64,
            storage_driver, storage_key
     from inbox_attachments where account_id=$1 and token=$2`,
    [accountId, token],
  );
}

/** Load attachment bytes with tenant isolation (object store or legacy base64). */
export async function readInboxAttachmentBytes(
  accountId: string,
  token: string,
): Promise<{ buffer: Buffer; mime_type: string; file_name: string } | null> {
  const row = await getInboxAttachmentByToken(accountId, token);
  if (!row) return null;
  if (row.storage_key && row.storage_driver && row.storage_driver !== "db_legacy") {
    const { getTenantObject } = await import("@/lib/storage/object-store");
    const buffer = await getTenantObject({
      accountId,
      key: row.storage_key,
      driver: row.storage_driver as "local" | "s3",
    });
    return { buffer, mime_type: row.mime_type, file_name: row.file_name };
  }
  if (!row.content_base64) return null;
  return {
    buffer: Buffer.from(row.content_base64, "base64"),
    mime_type: row.mime_type,
    file_name: row.file_name,
  };
}

export function inboxAttachmentPublicPath(token: string) {
  return `/api/inbox/files/${encodeURIComponent(token)}`;
}
