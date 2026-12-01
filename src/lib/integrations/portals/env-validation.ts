export type EnvCheck = {
  name: string;
  present: boolean;
  required_for_production: boolean;
  note: string;
};

/**
 * Validate environment for portal production readiness.
 * Missing keys do not crash demo — they block claiming live Connected.
 */
export function validatePortalEnvironment(): {
  ok_for_demo: boolean;
  ok_for_live_claims: boolean;
  checks: EnvCheck[];
  blockers: string[];
} {
  const checks: EnvCheck[] = [
    {
      name: "PORTAL_CREDENTIALS_KEY",
      present: Boolean(process.env.PORTAL_CREDENTIALS_KEY?.trim()),
      required_for_production: true,
      note: "Encrypts portal credentials at rest. Falls back to N8N_WEBHOOK_SECRET or demo key.",
    },
    {
      name: "PORTAL_WEBHOOK_SECRET",
      present: Boolean(process.env.PORTAL_WEBHOOK_SECRET?.trim()),
      required_for_production: true,
      note: "Required to reject unsigned portal webhooks in production.",
    },
    {
      name: "N8N_WEBHOOK_SECRET",
      present: Boolean(process.env.N8N_WEBHOOK_SECRET?.trim()),
      required_for_production: false,
      note: "Optional; used for n8n and as credential-key fallback.",
    },
    {
      name: "DATABASE_URL",
      present: Boolean(process.env.DATABASE_URL?.trim()),
      required_for_production: true,
      note: "Postgres required for multi-instance production (PGlite is demo-only).",
    },
  ];

  const blockers = checks
    .filter((c) => c.required_for_production && !c.present)
    .map((c) => `${c.name}: ${c.note}`);

  const usingDemoKey =
    !process.env.PORTAL_CREDENTIALS_KEY?.trim() && !process.env.N8N_WEBHOOK_SECRET?.trim();
  if (usingDemoKey) {
    blockers.push("PORTAL_CREDENTIALS_KEY: using built-in demo encryption key — not safe for production.");
  }

  return {
    ok_for_demo: true,
    ok_for_live_claims: blockers.length === 0,
    checks,
    blockers,
  };
}
