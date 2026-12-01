/**
 * Phase 9C — API vs browser auth consistency + CSRF smoke.
 *
 *   BASE_URL=http://127.0.0.1:3851 npx tsx scripts/verify-phase9c-auth.ts
 */
const BASE = process.env.BASE_URL || "http://127.0.0.1:3851";

type Jar = Map<string, string>;

function parseSetCookie(res: Response, jar: Jar) {
  const raw = res.headers.getSetCookie?.() || [];
  for (const c of raw) {
    const [pair] = c.split(";");
    const eq = pair.indexOf("=");
    if (eq > 0) jar.set(pair.slice(0, eq), pair.slice(eq + 1));
  }
}

function cookieHeader(jar: Jar) {
  return [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
}

async function req(
  path: string,
  init: RequestInit & { jar?: Jar } = {},
) {
  const headers = new Headers(init.headers || {});
  if (init.jar?.size) headers.set("cookie", cookieHeader(init.jar));
  if (!headers.has("origin")) headers.set("origin", BASE);
  if (init.body && !headers.has("content-type")) {
    headers.set("content-type", "application/json");
  }
  const { jar, ...rest } = init;
  const res = await fetch(`${BASE}${path}`, { ...rest, headers, redirect: "manual" });
  if (jar) parseSetCookie(res, jar);
  const text = await res.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = text;
  }
  return { res, json, text };
}

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}

async function main() {
  const failures: string[] = [];
  const pass = (n: string) => console.log(`PASS ${n}`);
  const fail = (n: string, e: unknown) => {
    failures.push(`${n}: ${e instanceof Error ? e.message : String(e)}`);
    console.error(`FAIL ${n}: ${failures[failures.length - 1]}`);
  };

  // Browser navigation still redirects
  try {
    const { res } = await req("/portal");
    assert(res.status === 307 || res.status === 302, `portal nav ${res.status}`);
    const loc = res.headers.get("location") || "";
    assert(loc.includes("/login"), `expected login redirect, got ${loc}`);
    pass("browser /portal redirects to login");
  } catch (e) {
    fail("browser /portal redirects to login", e);
  }

  // API unauthenticated → 401 JSON
  try {
    const { res, json } = await req("/api/leads");
    assert(res.status === 401, `api leads status ${res.status}`);
    assert((json as { error?: string }).error === "unauthorized", "body");
    pass("API /api/leads returns 401 JSON");
  } catch (e) {
    fail("API /api/leads returns 401 JSON", e);
  }

  try {
    const { res, json } = await req("/api/inventory/csv", { method: "POST", body: "{}" });
    assert(res.status === 401, `csv ${res.status}`);
    assert((json as { error?: string }).error === "unauthorized", "csv body");
    pass("API mutating without session returns 401");
  } catch (e) {
    fail("API mutating without session returns 401", e);
  }

  // CSRF foreign origin rejected when authenticated
  try {
    const jar: Jar = new Map();
    const login = await req("/api/auth/login", {
      method: "POST",
      jar,
      body: JSON.stringify({ email: "meera@auraestates.in", password: "demo1234" }),
    });
    assert(login.res.status === 200, `login ${login.res.status}`);

    const csrf = await req("/api/listings", {
      method: "POST",
      jar,
      headers: { origin: "https://evil.example" },
      body: JSON.stringify({ property_code: "X", title: "Y" }),
    });
    assert(csrf.res.status === 403, `csrf status ${csrf.res.status}`);
    assert((csrf.json as { error?: string }).error === "csrf_rejected", "csrf body");
    pass("CSRF rejects foreign Origin");
  } catch (e) {
    fail("CSRF rejects foreign Origin", e);
  }

  // Dealer forbidden on admin API → 403 JSON
  try {
    const jar: Jar = new Map();
    await req("/api/auth/login", {
      method: "POST",
      jar,
      body: JSON.stringify({ email: "meera@auraestates.in", password: "demo1234" }),
    });
    const admin = await req("/api/admin/features", { jar });
    assert(admin.res.status === 403, `admin ${admin.res.status}`);
    assert((admin.json as { error?: string }).error === "forbidden", "admin body");
    pass("dealer gets 403 JSON on admin API");
  } catch (e) {
    fail("dealer gets 403 JSON on admin API", e);
  }

  // Cross-tenant listing → 404 JSON
  try {
    const aura: Jar = new Map();
    const nest: Jar = new Map();
    await req("/api/auth/login", {
      method: "POST",
      jar: aura,
      body: JSON.stringify({ email: "meera@auraestates.in", password: "demo1234" }),
    });
    await req("/api/auth/login", {
      method: "POST",
      jar: nest,
      body: JSON.stringify({ email: "arjun@nestfind.in", password: "demo1234" }),
    });
    const list = await req("/api/listings?limit=1", { jar: nest });
    const id = (list.json as { listings?: { id: string }[] }).listings?.[0]?.id;
    assert(id, "need nest listing");
    const cross = await req(`/api/listings/${id}`, { jar: aura });
    assert(cross.res.status === 404, `cross ${cross.res.status}`);
    pass("cross-tenant listing returns 404 JSON");
  } catch (e) {
    fail("cross-tenant listing returns 404 JSON", e);
  }

  console.log("---");
  if (failures.length) {
    console.error(`${failures.length} failure(s)`);
    process.exit(1);
  }
  console.log("All Phase 9C auth/CSRF checks passed");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
