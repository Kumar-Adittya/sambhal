import {
  exotelEnvCredentials,
  hasExotelEnvCredentials,
  voiceCertificationDryRun,
  voiceLiveAuthorized,
  voiceProviderMode,
  voiceStagingCallAuthorized,
} from "@/lib/voice/env";

export type ConfigIssueKind = "missing" | "empty" | "malformed" | "invalid";

export type ConfigIssue = {
  key: string;
  kind: ConfigIssueKind;
  detail: string;
};

export type StagingConfigAudit = {
  ready: boolean;
  phase: "phase2_connectivity";
  providerMode: string | null;
  issues: ConfigIssue[];
  present: string[];
  flags: {
    voice_provider_mode_sandbox: boolean;
    exotel_creds: boolean;
    webhook_secret: boolean;
    dnd_enforcement_enabled: boolean;
    certification_dry_run: boolean;
    staging_call_authorized: boolean;
    live_authorized: boolean;
    production_auth_disabled: boolean;
  };
  /** True when mode is mock or unset — Phase 2 must not treat this as staging. */
  silently_mock: boolean;
};

function rawEnv(key: string): string | undefined {
  const v = process.env[key];
  if (v === undefined) return undefined;
  return v;
}

function checkPresent(key: string, issues: ConfigIssue[], present: string[], opts?: { minLen?: number }) {
  const raw = rawEnv(key);
  if (raw === undefined) {
    issues.push({ key, kind: "missing", detail: "not set" });
    return false;
  }
  const v = raw.trim();
  if (!v) {
    issues.push({ key, kind: "empty", detail: "set but empty" });
    return false;
  }
  if (opts?.minLen && v.length < opts.minLen) {
    issues.push({
      key,
      kind: "malformed",
      detail: `length ${v.length} < ${opts.minLen}`,
    });
    return false;
  }
  present.push(key);
  return true;
}

/**
 * Phase 2 staging configuration audit.
 * Never returns secret values. Does not rewrite env or fall back to mock.
 */
export function auditPhase2StagingConfig(): StagingConfigAudit {
  const issues: ConfigIssue[] = [];
  const present: string[] = [];

  const modeRaw = rawEnv("VOICE_PROVIDER_MODE");
  const mode = modeRaw?.trim().toLowerCase() ?? null;
  if (modeRaw === undefined) {
    issues.push({
      key: "VOICE_PROVIDER_MODE",
      kind: "missing",
      detail: "required=sandbox for Phase 2; unset defaults to mock in runtime but audit treats as missing",
    });
  } else if (!mode) {
    issues.push({ key: "VOICE_PROVIDER_MODE", kind: "empty", detail: "empty" });
  } else if (mode === "mock") {
    issues.push({
      key: "VOICE_PROVIDER_MODE",
      kind: "invalid",
      detail: "mock is not valid for Phase 2 staging connectivity (no silent fallback)",
    });
  } else if (mode === "live") {
    issues.push({
      key: "VOICE_PROVIDER_MODE",
      kind: "invalid",
      detail: "live is production mode — Phase 2 requires sandbox",
    });
  } else if (mode !== "sandbox") {
    issues.push({
      key: "VOICE_PROVIDER_MODE",
      kind: "malformed",
      detail: `unexpected value (not printed)`,
    });
  } else {
    present.push("VOICE_PROVIDER_MODE");
  }

  checkPresent("EXOTEL_API_KEY", issues, present, { minLen: 4 });
  checkPresent("EXOTEL_API_TOKEN", issues, present, { minLen: 4 });
  checkPresent("EXOTEL_SID", issues, present, { minLen: 4 });
  // subdomain optional
  if (rawEnv("EXOTEL_SUBDOMAIN")?.trim()) present.push("EXOTEL_SUBDOMAIN");
  if (rawEnv("EXOTEL_CALLER_ID")?.trim()) present.push("EXOTEL_CALLER_ID");
  checkPresent("EXOTEL_WEBHOOK_SECRET", issues, present, { minLen: 8 });

  const dndRaw = rawEnv("VOICE_DND_ENFORCEMENT");
  if (dndRaw === undefined) {
    issues.push({
      key: "VOICE_DND_ENFORCEMENT",
      kind: "missing",
      detail: "required enabled (local|provider|required)",
    });
  } else if (!dndRaw.trim()) {
    issues.push({ key: "VOICE_DND_ENFORCEMENT", kind: "empty", detail: "empty" });
  } else if (!["local", "provider", "required"].includes(dndRaw.trim().toLowerCase())) {
    issues.push({ key: "VOICE_DND_ENFORCEMENT", kind: "malformed", detail: "unsupported value" });
  } else {
    present.push("VOICE_DND_ENFORCEMENT");
  }

  const dryRaw = rawEnv("VOICE_CERTIFICATION_DRY_RUN");
  if (dryRaw === undefined) {
    issues.push({
      key: "VOICE_CERTIFICATION_DRY_RUN",
      kind: "missing",
      detail: "required=true for Phase 2",
    });
  } else if (dryRaw.trim().toLowerCase() !== "true") {
    issues.push({
      key: "VOICE_CERTIFICATION_DRY_RUN",
      kind: "invalid",
      detail: "must be true for Phase 2 (no real wallet deductions)",
    });
  } else {
    present.push("VOICE_CERTIFICATION_DRY_RUN");
  }

  // Production auth must stay off
  if (voiceLiveAuthorized()) {
    issues.push({
      key: "VOICE_LIVE_AUTHORIZED",
      kind: "invalid",
      detail: "must not be true during Phase 2",
    });
  } else {
    present.push("VOICE_LIVE_AUTHORIZED_off");
  }

  // Staging PSTN auth should be off for this phase
  if (voiceStagingCallAuthorized()) {
    issues.push({
      key: "VOICE_STAGING_CALL_AUTHORIZED",
      kind: "invalid",
      detail: "must be false/unset in Phase 2 (no PSTN)",
    });
  } else {
    present.push("VOICE_STAGING_CALL_AUTHORIZED_off");
  }

  const silently_mock = mode === null || mode === "mock" || modeRaw === undefined;
  const ready =
    mode === "sandbox" &&
    hasExotelEnvCredentials() &&
    Boolean(exotelEnvCredentials().webhookSecret) &&
    Boolean(dndRaw?.trim()) &&
    dryRaw?.trim().toLowerCase() === "true" &&
    !voiceLiveAuthorized() &&
    !voiceStagingCallAuthorized();

  return {
    ready,
    phase: "phase2_connectivity",
    providerMode: mode,
    issues,
    present,
    flags: {
      voice_provider_mode_sandbox: mode === "sandbox",
      exotel_creds: hasExotelEnvCredentials(),
      webhook_secret: Boolean(exotelEnvCredentials().webhookSecret),
      dnd_enforcement_enabled: ["local", "provider", "required"].includes(
        (dndRaw || "").trim().toLowerCase(),
      ),
      certification_dry_run: voiceCertificationDryRun(),
      staging_call_authorized: voiceStagingCallAuthorized(),
      live_authorized: voiceLiveAuthorized(),
      production_auth_disabled: !voiceLiveAuthorized(),
    },
    silently_mock,
  };
}

export function classifyExotelHttpFailure(input: {
  httpStatus?: number;
  error?: string;
}): "auth_failure" | "network_failure" | "provider_error" {
  if (input.httpStatus === 401 || input.httpStatus === 403) return "auth_failure";
  const err = (input.error || "").toLowerCase();
  if (err.includes("network") || err.includes("fetch") || err.includes("econn") || err.includes("enotfound")) {
    return "network_failure";
  }
  if (!input.httpStatus) return "network_failure";
  return "provider_error";
}
