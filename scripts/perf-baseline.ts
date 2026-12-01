/**
 * Controlled concurrency performance baseline (local).
 * Does not invent production capacity — prints measured timings only.
 *
 *   BASE_URL=http://127.0.0.1:3851 CONCURRENCY=5 ITERATIONS=20 \
 *     npx tsx scripts/perf-baseline.ts
 */
const BASE = process.env.BASE_URL || "http://127.0.0.1:3851";
const CONCURRENCY = Math.max(1, Number(process.env.CONCURRENCY || 5));
const ITERATIONS = Math.max(1, Number(process.env.ITERATIONS || 20));

type Sample = { ms: number; status: number; ok: boolean };

async function login(): Promise<string> {
  const res = await fetch(`${BASE}/api/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      email: process.env.PERF_EMAIL || "meera@auraestates.in",
      password: process.env.PERF_PASSWORD || "demo1234",
    }),
  });
  const cookie = res.headers.getSetCookie?.()?.find((c) => c.startsWith("sambhal_session="));
  const fallback = res.headers.get("set-cookie");
  const raw = cookie || fallback || "";
  const token = raw.split(";")[0];
  if (!token.includes("sambhal_session=")) {
    throw new Error(`login failed: ${res.status}`);
  }
  return token;
}

async function timed(path: string, init: RequestInit): Promise<Sample> {
  const t0 = performance.now();
  try {
    const res = await fetch(`${BASE}${path}`, init);
    await res.arrayBuffer();
    const ms = performance.now() - t0;
    return { ms, status: res.status, ok: res.status >= 200 && res.status < 400 };
  } catch {
    return { ms: performance.now() - t0, status: 0, ok: false };
  }
}

function stats(samples: Sample[]) {
  const ms = samples.map((s) => s.ms).sort((a, b) => a - b);
  const ok = samples.filter((s) => s.ok).length;
  const p = (q: number) => ms[Math.min(ms.length - 1, Math.floor(q * (ms.length - 1)))] ?? 0;
  const sum = ms.reduce((a, b) => a + b, 0);
  return {
    n: samples.length,
    ok,
    error_rate: samples.length ? 1 - ok / samples.length : 1,
    avg_ms: samples.length ? sum / samples.length : 0,
    p50_ms: p(0.5),
    p95_ms: p(0.95),
    max_ms: ms[ms.length - 1] || 0,
    throughput_rps: sum > 0 ? (samples.length / sum) * 1000 : 0,
  };
}

async function runPool(label: string, fn: () => Promise<Sample>) {
  const samples: Sample[] = [];
  let i = 0;
  async function worker() {
    while (i < ITERATIONS) {
      const idx = i++;
      if (idx >= ITERATIONS) break;
      samples.push(await fn());
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
  const s = stats(samples);
  console.log(
    JSON.stringify({
      scenario: label,
      concurrency: CONCURRENCY,
      iterations: ITERATIONS,
      ...s,
    }),
  );
  return s;
}

async function main() {
  console.log(
    JSON.stringify({
      base: BASE,
      concurrency: CONCURRENCY,
      iterations: ITERATIONS,
      started_at: new Date().toISOString(),
    }),
  );

  const cookie = await login();
  const auth = { cookie };

  await runPool("login", () =>
    timed("/api/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        email: "meera@auraestates.in",
        password: "demo1234",
      }),
    }),
  );

  await runPool("dealer_leads_list", () =>
    timed("/api/leads?limit=50", { headers: auth }),
  );

  await runPool("dealer_listings_search", () =>
    timed("/api/listings?q=flat&limit=50", { headers: auth }),
  );

  await runPool("billing_entitlements_indirect_csv_get", () =>
    timed("/api/inventory/csv?action=history", { headers: auth }),
  );

  await runPool("public_microsite_page", () => timed("/site/aura-estates", {}));

  await runPool("public_enquiry_cta", () =>
    timed("/api/cta", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        slug: "aura-estates",
        source: "perf_baseline",
        path: "/site/aura-estates",
      }),
    }),
  );

  await runPool("health", () => timed("/api/health", {}));

  console.log(
    JSON.stringify({
      finished_at: new Date().toISOString(),
      note: "Results are local measurements only — not production capacity claims.",
    }),
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
