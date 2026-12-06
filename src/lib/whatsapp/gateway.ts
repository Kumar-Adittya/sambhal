/**
 * Phase 5 — Central WhatsApp multi-connection gateway.
 *
 * Resolves tenant → connection → WABA → phone → encrypted credentials for
 * outbound sends and inbound webhook routing. Falls back to legacy
 * account_wa / wa_credentials when multi-connection rows are absent.
 *
 * Credentials never leave the server; callers receive decrypted secrets only
 * in-process for Graph API use.
 */
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import {
  decryptPortalCredentials,
} from "@/lib/integrations/portals/crypto";
import { logWarn } from "@/lib/observability/logger";
import {
  getWaAdminGate,
  getWaCredentialsServerOnly,
  type WaAdminGate,
} from "@/lib/whatsapp/cloud-api";
import { multiConnectionSchemaReady } from "@/lib/whatsapp/multi-connection";

export type WaGatewayResolveInput = {
  accountId: string;
  connectionId?: string | null;
  phoneNumberId?: string | null;
};

export type WaResolvedSendContext = {
  accountId: string;
  connectionId: string | null;
  phoneNumberId: string | null;
  wabaId: string | null;
  displayNumber: string | null;
  accessToken: string | null;
  mode: string;
  connectionStatus: string;
  source: "multi_connection" | "legacy";
  gate: WaAdminGate;
  liveOutboundAllowed: boolean;
  blockReason:
    | "suspended_by_admin"
    | "reauth_required"
    | "disconnected"
    | "connection_missing"
    | "credentials_missing"
    | null;
};

export type WaInboundRoute = {
  accountId: string;
  connectionId: string | null;
  phoneNumberId: string | null;
  wabaId: string | null;
  source: "wa_phone_numbers" | "legacy";
};

function decryptBlob(enc: string | null | undefined): string | undefined {
  if (!enc) return undefined;
  if (enc.startsWith("v1:")) {
    const data = decryptPortalCredentials(enc);
    return data?.value || undefined;
  }
  if (enc.startsWith("vault:")) {
    try {
      return Buffer.from(enc.slice(6), "base64").toString("utf8") || undefined;
    } catch {
      return undefined;
    }
  }
  return undefined;
}

/**
 * Resolve outbound send context for a tenant (optional connection / phone).
 * Enforces tenant isolation: connectionId/phoneNumberId must belong to accountId.
 */
export async function resolveWaSendContext(
  input: WaGatewayResolveInput,
): Promise<WaResolvedSendContext> {
  await ensureSeeded();
  const gate = await getWaAdminGate(input.accountId);
  const schemaOk = await multiConnectionSchemaReady();

  if (schemaOk) {
    const multi = await resolveFromMultiConnection(input);
    if (multi) {
      const blockReason = deriveBlockReason(gate, multi.connectionStatus, multi.accessToken);
      return {
        ...multi,
        gate,
        liveOutboundAllowed:
          gate.live_outbound_allowed &&
          multi.connectionStatus === "connected" &&
          Boolean(multi.accessToken && multi.phoneNumberId) &&
          !blockReason,
        blockReason,
      };
    }
    // Explicit connection requested but not found for this tenant → fail closed.
    if (input.connectionId?.trim()) {
      return {
        accountId: input.accountId,
        connectionId: null,
        phoneNumberId: null,
        wabaId: null,
        displayNumber: null,
        accessToken: null,
        mode: gate.mode,
        connectionStatus: "disconnected",
        source: "multi_connection",
        gate,
        liveOutboundAllowed: false,
        blockReason: "connection_missing",
      };
    }
  }

  return resolveFromLegacy(input.accountId, gate, input.phoneNumberId);
}

async function resolveFromMultiConnection(
  input: WaGatewayResolveInput,
): Promise<Omit<
  WaResolvedSendContext,
  "gate" | "liveOutboundAllowed" | "blockReason"
> | null> {
  const connectionId = input.connectionId?.trim() || null;
  const phoneNumberId = input.phoneNumberId?.trim() || null;

  let conn = connectionId
    ? await sqlOne<{
        id: string;
        waba_id: string | null;
        connection_status: string;
        mode: string;
        suspended_by_admin: boolean | null;
        reauth_required_at: string | null;
      }>(
        `select id, waba_id, connection_status, mode, suspended_by_admin, reauth_required_at
         from wa_connections
         where account_id = $1 and id = $2
         limit 1`,
        [input.accountId, connectionId],
      )
    : await sqlOne<{
        id: string;
        waba_id: string | null;
        connection_status: string;
        mode: string;
        suspended_by_admin: boolean | null;
        reauth_required_at: string | null;
      }>(
        `select id, waba_id, connection_status, mode, suspended_by_admin, reauth_required_at
         from wa_connections
         where account_id = $1 and is_default = true
         limit 1`,
        [input.accountId],
      );

  if (!conn && !connectionId) {
    return null;
  }
  if (!conn) return null;

  let phone = phoneNumberId
    ? await sqlOne<{
        phone_number_id: string;
        display_number: string | null;
        status: string;
      }>(
        `select phone_number_id, display_number, status
         from wa_phone_numbers
         where account_id = $1 and connection_id = $2 and phone_number_id = $3
         limit 1`,
        [input.accountId, conn.id, phoneNumberId],
      )
    : await sqlOne<{
        phone_number_id: string;
        display_number: string | null;
        status: string;
      }>(
        `select phone_number_id, display_number, status
         from wa_phone_numbers
         where account_id = $1 and connection_id = $2 and is_default = true
         limit 1`,
        [input.accountId, conn.id],
      );

  // If a phone was requested on the default connection path, also allow
  // looking up by phone within the same tenant (any of their connections).
  if (!phone && phoneNumberId && !connectionId) {
    const byPhone = await sqlOne<{
      connection_id: string;
      phone_number_id: string;
      display_number: string | null;
      status: string;
    }>(
      `select connection_id, phone_number_id, display_number, status
       from wa_phone_numbers
       where account_id = $1 and phone_number_id = $2
       limit 1`,
      [input.accountId, phoneNumberId],
    );
    if (byPhone) {
      const altConn = await sqlOne<{
        id: string;
        waba_id: string | null;
        connection_status: string;
        mode: string;
        suspended_by_admin: boolean | null;
        reauth_required_at: string | null;
      }>(
        `select id, waba_id, connection_status, mode, suspended_by_admin, reauth_required_at
         from wa_connections where account_id = $1 and id = $2`,
        [input.accountId, byPhone.connection_id],
      );
      if (altConn) {
        conn = altConn;
        phone = byPhone;
      }
    }
  }

  const cred = await sqlOne<{
    access_token_encrypted: string | null;
  }>(
    `select access_token_encrypted from wa_connection_credentials
     where account_id = $1 and connection_id = $2`,
    [input.accountId, conn.id],
  );

  let accessToken = decryptBlob(cred?.access_token_encrypted) ?? null;
  // Dual-write lag: fall back to legacy ciphertext for this tenant only.
  if (!accessToken) {
    const legacy = await getWaCredentialsServerOnly(input.accountId);
    accessToken = legacy?.access_token ?? null;
  }

  return {
    accountId: input.accountId,
    connectionId: conn.id,
    phoneNumberId: phone?.phone_number_id ?? null,
    wabaId: conn.waba_id,
    displayNumber: phone?.display_number ?? null,
    accessToken,
    mode: conn.mode || "demo",
    connectionStatus: conn.connection_status || "disconnected",
    source: "multi_connection",
  };
}

async function resolveFromLegacy(
  accountId: string,
  gate: WaAdminGate,
  phoneNumberId?: string | null,
): Promise<WaResolvedSendContext> {
  const creds = await getWaCredentialsServerOnly(accountId);
  const resolvedPhone =
    phoneNumberId?.trim() || creds?.phone_number_id || null;
  // Tenant isolation: if a phone was requested, it must match legacy phone.
  if (
    phoneNumberId?.trim() &&
    creds?.phone_number_id &&
    phoneNumberId.trim() !== creds.phone_number_id
  ) {
    return {
      accountId,
      connectionId: null,
      phoneNumberId: null,
      wabaId: null,
      displayNumber: null,
      accessToken: null,
      mode: gate.mode,
      connectionStatus: gate.connection_status,
      source: "legacy",
      gate,
      liveOutboundAllowed: false,
      blockReason: "connection_missing",
    };
  }

  const blockReason = deriveBlockReason(
    gate,
    gate.connection_status,
    creds?.access_token ?? null,
  );
  return {
    accountId,
    connectionId: null,
    phoneNumberId: resolvedPhone,
    wabaId: creds?.waba_id ?? null,
    displayNumber: null,
    accessToken: creds?.access_token ?? null,
    mode: gate.mode,
    connectionStatus: gate.connection_status,
    source: "legacy",
    gate,
    liveOutboundAllowed:
      gate.live_outbound_allowed &&
      Boolean(creds?.access_token && resolvedPhone) &&
      !blockReason,
    blockReason,
  };
}

function deriveBlockReason(
  gate: WaAdminGate,
  connectionStatus: string,
  accessToken: string | null,
): WaResolvedSendContext["blockReason"] {
  if (gate.block_reason) return gate.block_reason;
  if (connectionStatus === "disconnected" || connectionStatus === "error") {
    return "disconnected";
  }
  if (!accessToken) return "credentials_missing";
  return null;
}

/**
 * Inbound routing: map Meta phone_number_id / WABA to tenant + connection.
 * Prefer wa_phone_numbers.live_routing; fall back to legacy account_wa.
 * Never cross-tenant: phone_number_id is globally unique for live routing.
 */
export async function resolveInboundWaRoute(input: {
  phoneNumberId?: string | null;
  wabaId?: string | null;
}): Promise<WaInboundRoute | null> {
  await ensureSeeded();
  const phoneNumberId = input.phoneNumberId?.trim() || null;
  const wabaId = input.wabaId?.trim() || null;

  if (await multiConnectionSchemaReady()) {
    if (phoneNumberId) {
      const row = await sqlOne<{
        account_id: string;
        connection_id: string;
        phone_number_id: string;
        waba_id: string | null;
      }>(
        `select p.account_id, p.connection_id, p.phone_number_id, c.waba_id
         from wa_phone_numbers p
         join wa_connections c on c.id = p.connection_id and c.account_id = p.account_id
         where p.phone_number_id = $1
         order by p.live_routing desc, p.is_default desc
         limit 1`,
        [phoneNumberId],
      );
      if (row) {
        return {
          accountId: row.account_id,
          connectionId: row.connection_id,
          phoneNumberId: row.phone_number_id,
          wabaId: row.waba_id,
          source: "wa_phone_numbers",
        };
      }
    }
    if (wabaId) {
      const row = await sqlOne<{
        account_id: string;
        id: string;
        waba_id: string | null;
      }>(
        `select account_id, id, waba_id from wa_connections
         where waba_id = $1
         order by is_default desc
         limit 1`,
        [wabaId],
      );
      if (row) {
        const phone = await sqlOne<{ phone_number_id: string }>(
          `select phone_number_id from wa_phone_numbers
           where connection_id = $1 and is_default = true limit 1`,
          [row.id],
        );
        return {
          accountId: row.account_id,
          connectionId: row.id,
          phoneNumberId: phone?.phone_number_id ?? null,
          wabaId: row.waba_id,
          source: "wa_phone_numbers",
        };
      }
    }
  }

  if (phoneNumberId) {
    const aw = await sqlOne<{ account_id: string; waba_id: string | null }>(
      `select account_id, waba_id from account_wa where phone_number_id=$1`,
      [phoneNumberId],
    );
    if (aw) {
      return {
        accountId: aw.account_id,
        connectionId: null,
        phoneNumberId,
        wabaId: aw.waba_id,
        source: "legacy",
      };
    }
    const cred = await sqlOne<{ account_id: string; waba_id: string | null }>(
      `select account_id, waba_id from wa_credentials where phone_number_id=$1`,
      [phoneNumberId],
    );
    if (cred) {
      return {
        accountId: cred.account_id,
        connectionId: null,
        phoneNumberId,
        wabaId: cred.waba_id,
        source: "legacy",
      };
    }
  }

  if (wabaId) {
    const aw = await sqlOne<{ account_id: string; phone_number_id: string | null }>(
      `select account_id, phone_number_id from account_wa where waba_id=$1`,
      [wabaId],
    );
    if (aw) {
      return {
        accountId: aw.account_id,
        connectionId: null,
        phoneNumberId: aw.phone_number_id,
        wabaId,
        source: "legacy",
      };
    }
    const cred = await sqlOne<{
      account_id: string;
      phone_number_id: string | null;
    }>(`select account_id, phone_number_id from wa_credentials where waba_id=$1`, [
      wabaId,
    ]);
    if (cred) {
      return {
        accountId: cred.account_id,
        connectionId: null,
        phoneNumberId: cred.phone_number_id,
        wabaId,
        source: "legacy",
      };
    }
  }

  logWarn("wa.gateway.inbound_unmapped", {
    phone_number_id: phoneNumberId,
    waba_id: wabaId,
  });
  return null;
}

/** List connections for a tenant (no secrets). */
export async function listWaConnections(accountId: string) {
  await ensureSeeded();
  if (!(await multiConnectionSchemaReady())) {
    const gate = await getWaAdminGate(accountId);
    const creds = await getWaCredentialsServerOnly(accountId);
    return [
      {
        id: null as string | null,
        waba_id: creds?.waba_id ?? null,
        phone_number_id: creds?.phone_number_id ?? null,
        display_number: null as string | null,
        is_default: true,
        connection_status: gate.connection_status,
        mode: gate.mode,
        suspended_by_admin: gate.suspended_by_admin,
        reauth_required: gate.reauth_required,
        source: "legacy" as const,
      },
    ];
  }

  const rows = await sql<{
    id: string;
    waba_id: string | null;
    connection_status: string;
    mode: string;
    is_default: boolean;
    suspended_by_admin: boolean | null;
    reauth_required_at: string | null;
    phone_number_id: string | null;
    display_number: string | null;
  }>(
    `select c.id, c.waba_id, c.connection_status, c.mode, c.is_default,
            c.suspended_by_admin, c.reauth_required_at,
            p.phone_number_id, p.display_number
     from wa_connections c
     left join wa_phone_numbers p
       on p.connection_id = c.id and p.is_default = true
     where c.account_id = $1
     order by c.is_default desc, c.created_at asc`,
    [accountId],
  );

  return rows.map((r) => ({
    id: r.id,
    waba_id: r.waba_id,
    phone_number_id: r.phone_number_id,
    display_number: r.display_number,
    is_default: r.is_default,
    connection_status: r.connection_status,
    mode: r.mode,
    suspended_by_admin: Boolean(r.suspended_by_admin),
    reauth_required: Boolean(r.reauth_required_at),
    source: "multi_connection" as const,
  }));
}
