import { waGraphVersion } from "@/lib/whatsapp/graph-version";
/**
 * Operator Meta connectivity probes — Graph calls only when server credentials exist.
 * Never fabricates success. Never returns secret values.
 */
import { ensureSeeded } from "@/lib/db";
import { getWaCredentialsServerOnly, testWaConnection } from "@/lib/whatsapp/cloud-api";
import { syncWaTemplates } from "@/lib/whatsapp/templates";
import { sanitizeWaDiagnostic, sanitizeMetaMessageId } from "@/lib/whatsapp/sanitize-diagnostics";
import { recordCertificationEvidence } from "@/lib/whatsapp/certification-evidence";

export type MetaProbeResult = {
  checked_at: string;
  account_id: string;
  attempted: boolean;
  blockers: string[];
  access_token: { ok: boolean; detail: string };
  waba: { ok: boolean; waba_id_present: boolean; detail: string };
  phone_number: {
    ok: boolean;
    phone_number_id_present: boolean;
    display_phone_present: boolean;
    detail: string;
  };
  webhook_subscription: {
    ok: boolean;
    detail: string;
  };
  templates: {
    ok: boolean;
    synced: number;
    detail: string;
  };
  connection_test: {
    ok: boolean;
    detail: string;
  };
};

function graphVersion() {
  return waGraphVersion();
}

/**
 * Probe Meta Graph for a tenant. Skips network when credentials incomplete.
 * Webhook subscription cannot be proven from Graph alone without app-level token;
 * we report configured-vs-verified honestly.
 */
export async function probeMetaConnectivity(accountId: string): Promise<MetaProbeResult> {
  await ensureSeeded();
  const checked_at = new Date().toISOString();
  const blockers: string[] = [];
  const creds = await getWaCredentialsServerOnly(accountId);

  const base: MetaProbeResult = {
    checked_at,
    account_id: accountId,
    attempted: false,
    blockers,
    access_token: { ok: false, detail: "not_attempted" },
    waba: { ok: false, waba_id_present: false, detail: "not_attempted" },
    phone_number: {
      ok: false,
      phone_number_id_present: false,
      display_phone_present: false,
      detail: "not_attempted",
    },
    webhook_subscription: {
      ok: false,
      detail:
        "Webhook subscription is verified only via Meta App Dashboard + successful GET challenge / inbound POST — not inferred from config.",
    },
    templates: { ok: false, synced: 0, detail: "not_attempted" },
    connection_test: { ok: false, detail: "not_attempted" },
  };

  if (!creds?.access_token?.trim()) {
    blockers.push("access_token_missing");
    base.access_token = { ok: false, detail: "missing" };
  }
  if (!creds?.waba_id?.trim()) {
    blockers.push("waba_id_missing");
    base.waba = { ok: false, waba_id_present: false, detail: "missing" };
  } else {
    base.waba = { ok: false, waba_id_present: true, detail: "present_not_validated" };
  }
  if (!creds?.phone_number_id?.trim()) {
    blockers.push("phone_number_id_missing");
    base.phone_number = {
      ok: false,
      phone_number_id_present: false,
      display_phone_present: false,
      detail: "missing",
    };
  } else {
    base.phone_number = {
      ok: false,
      phone_number_id_present: true,
      display_phone_present: false,
      detail: "present_not_validated",
    };
  }

  if (blockers.length > 0) {
    return base;
  }

  base.attempted = true;
  const version = graphVersion();
  const token = creds!.access_token!.trim();
  const phoneId = creds!.phone_number_id!.trim();
  const wabaId = creds!.waba_id!.trim();

  // 1) Validate access token + phone registration via phone number node
  try {
    const phoneUrl = `https://graph.facebook.com/${version}/${phoneId}?fields=display_phone_number,verified_name,quality_rating`;
    const res = await fetch(phoneUrl, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(15_000),
    });
    const json = (await res.json()) as {
      display_phone_number?: string;
      verified_name?: string;
      error?: { message?: string; code?: number };
    };
    if (!res.ok) {
      const detail = sanitizeWaDiagnostic(json.error?.message || `HTTP ${res.status}`) || "phone_lookup_failed";
      base.access_token = { ok: false, detail };
      base.phone_number = {
        ok: false,
        phone_number_id_present: true,
        display_phone_present: false,
        detail,
      };
      blockers.push("phone_graph_lookup_failed");
    } else {
      base.access_token = { ok: true, detail: "graph_accepted_bearer" };
      base.phone_number = {
        ok: true,
        phone_number_id_present: true,
        display_phone_present: Boolean(json.display_phone_number),
        detail: json.verified_name
          ? `registered name present; display ${json.display_phone_number ? "present" : "absent"}`
          : `display ${json.display_phone_number ? "present" : "absent"}`,
      };
    }
  } catch (e) {
    const detail = sanitizeWaDiagnostic(e instanceof Error ? e.message : "phone_lookup_error") || "error";
    base.access_token = { ok: false, detail };
    base.phone_number = {
      ok: false,
      phone_number_id_present: true,
      display_phone_present: false,
      detail,
    };
    blockers.push("phone_graph_lookup_error");
  }

  // 2) WABA info
  try {
    const wabaUrl = `https://graph.facebook.com/${version}/${wabaId}?fields=id,name,currency,timezone_id`;
    const res = await fetch(wabaUrl, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(15_000),
    });
    const json = (await res.json()) as {
      id?: string;
      name?: string;
      error?: { message?: string };
    };
    if (!res.ok) {
      const detail = sanitizeWaDiagnostic(json.error?.message || `HTTP ${res.status}`) || "waba_lookup_failed";
      base.waba = { ok: false, waba_id_present: true, detail };
      blockers.push("waba_graph_lookup_failed");
    } else {
      base.waba = {
        ok: Boolean(json.id),
        waba_id_present: true,
        detail: json.name ? "waba_name_present" : "waba_id_validated",
      };
    }
  } catch (e) {
    const detail = sanitizeWaDiagnostic(e instanceof Error ? e.message : "waba_lookup_error") || "error";
    base.waba = { ok: false, waba_id_present: true, detail };
    blockers.push("waba_graph_lookup_error");
  }

  // 3) Connection test (persists account_wa status)
  const conn = await testWaConnection(accountId);
  base.connection_test = {
    ok: conn.ok,
    detail: sanitizeWaDiagnostic(conn.message) || (conn.ok ? "ok" : "failed"),
  };
  if (!conn.ok) blockers.push("connection_test_failed");

  // 4) Template sync
  const sync = await syncWaTemplates(accountId);
  base.templates = {
    ok: sync.ok,
    synced: sync.synced,
    detail: sync.ok
      ? `synced_${sync.synced}`
      : sanitizeWaDiagnostic(sync.error) || "sync_failed",
  };
  if (!sync.ok) blockers.push("template_sync_failed");

  // Webhook: still not proven by Graph
  base.webhook_subscription = {
    ok: false,
    detail:
      "NOT VERIFIED in this probe — confirm Meta App webhook callback URL + verify token separately; inbound POST proves subscription.",
  };

  const probeOk =
    base.access_token.ok && base.waba.ok && base.phone_number.ok && base.connection_test.ok;
  await recordCertificationEvidence({
    accountId,
    wabaId,
    phoneNumberId: phoneId,
    eventType: "meta_probe",
    source: "meta_graph",
    status: probeOk ? "ok" : "failed",
    claimLive: probeOk,
    detail: {
      access_token_ok: base.access_token.ok,
      waba_ok: base.waba.ok,
      phone_ok: base.phone_number.ok,
      connection_test_ok: base.connection_test.ok,
      templates_synced: base.templates.synced,
      templates_ok: base.templates.ok,
    },
    recordedBy: "admin_probe",
  });

  if (base.templates.ok) {
    await recordCertificationEvidence({
      accountId,
      wabaId,
      phoneNumberId: phoneId,
      eventType: "template_sync",
      source: "meta_graph",
      status: "ok",
      claimLive: true,
      detail: { synced: base.templates.synced },
      recordedBy: "admin_probe",
    });
  }

  return base;
}

/** Evidence helper — never invents message ids. */
export function evidenceMessageId(id: string | null | undefined) {
  return sanitizeMetaMessageId(id);
}
