/**
 * Phase 9B authz / rate-limit / health regression (HTTP).
 * Requires a running Next server with seeded Postgres or PGlite.
 *
 *   BASE_URL=http://127.0.0.1:3851 npx tsx scripts/verify-phase9b-security.ts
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
  const single = res.headers.get("set-cookie");
  if (single && raw.length === 0) {
    const [pair] = single.split(";");
    const eq = pair.indexOf("=");
    if (eq > 0) jar.set(pair.slice(0, eq), pair.slice(eq + 1));
  }
}

function cookieHeader(jar: Jar) {
  return [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
}

async function req(
  path: string,
  init: RequestInit & { jar?: Jar; redirect?: RequestRedirect } = {},
) {
  const headers = new Headers(init.headers || {});
  if (init.jar?.size) headers.set("cookie", cookieHeader(init.jar));
  if (init.body && !headers.has("content-type")) {
    headers.set("content-type", "application/json");
  }
  const { jar, redirect = "manual", ...rest } = init;
  const res = await fetch(`${BASE}${path}`, { ...rest, headers, redirect });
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

async function login(email: string, password: string) {
  const jar: Jar = new Map();
  const { res, json } = await req("/api/auth/login", {
    method: "POST",
    jar,
    body: JSON.stringify({ email, password }),
  });
  assert(res.status === 200, `login failed for ${email}: ${res.status}`);
  assert((json as { ok?: boolean })?.ok, `login not ok for ${email}`);
  assert(jar.has("sambhal_session"), "missing session cookie");
  return jar;
}

async function main() {
  const failures: string[] = [];
  const pass = (name: string) => console.log(`PASS ${name}`);
  const fail = (name: string, err: unknown) => {
    const msg = err instanceof Error ? err.message : String(err);
    failures.push(`${name}: ${msg}`);
    console.error(`FAIL ${name}: ${msg}`);
  };

  // 1. Health
  try {
    const { res, json } = await req("/api/health");
    assert(res.status === 200, `health status ${res.status}`);
    assert((json as { status?: string }).status === "ok", "health not ok");
    assert(res.headers.get("x-request-id"), "missing x-request-id");
    pass("health + correlation id");
  } catch (e) {
    fail("health + correlation id", e);
  }

  // 2. Dealer logins first (before any login rate-limit hammering)
  let auraJar: Jar | null = null;
  let nestJar: Jar | null = null;
  try {
    auraJar = await login(
      process.env.AURA_EMAIL || "meera@auraestates.in",
      process.env.AURA_PASSWORD || "demo1234",
    );
    nestJar = await login(
      process.env.NEST_EMAIL || "arjun@nestfind.in",
      process.env.NEST_PASSWORD || "demo1234",
    );
    pass("dealer logins");
  } catch (e) {
    fail("dealer logins", e);
  }

  // 3. Unauthenticated dealer APIs
  try {
    const leads = await req("/api/leads");
    assert(
      leads.res.status === 307 ||
        leads.res.status === 302 ||
        leads.res.status === 401 ||
        leads.res.status === 403,
      `expected unauth deny, got ${leads.res.status}`,
    );
    const csv = await req("/api/inventory/csv", { method: "POST", body: "{}" });
    assert(
      csv.res.status === 307 ||
        csv.res.status === 302 ||
        csv.res.status === 401 ||
        csv.res.status === 403,
      `csv unauth ${csv.res.status}`,
    );
    const admin = await req("/api/admin/features");
    assert(
      admin.res.status === 307 ||
        admin.res.status === 302 ||
        admin.res.status === 401 ||
        admin.res.status === 403,
      `admin unauth ${admin.res.status}`,
    );
    pass("unauthenticated protected routes denied");
  } catch (e) {
    fail("unauthenticated protected routes denied", e);
  }

  // 4. Public lead must not accept foreign account_id without slug
  try {
    const { res, json } = await req("/api/leads", {
      method: "POST",
      body: JSON.stringify({
        account_id: "00000000-0000-0000-0000-000000000099",
        name: "Attacker",
        mobile: "9999999999",
        consent: true,
      }),
    });
    assert(res.status === 404, `expected 404 without slug, got ${res.status}`);
    assert(
      (json as { error?: string }).error === "account not found",
      "unexpected error body",
    );
    pass("public lead rejects raw account_id");
  } catch (e) {
    fail("public lead rejects raw account_id", e);
  }

  // 5. Cross-tenant listing GET by id (dealer A cookie vs nestfind listing)
  if (auraJar && nestJar) {
    try {
      const nestList = await req("/api/listings?limit=1", { jar: nestJar });
      const listings = (nestList.json as { listings?: { id: string }[] })?.listings || [];
      assert(listings.length > 0, "nestfind needs a listing");
      const foreignId = listings[0].id;
      const cross = await req(`/api/listings/${foreignId}`, { jar: auraJar });
      if (cross.res.status === 200) {
        const body = cross.json as { listing?: { id?: string } };
        if (body.listing?.id === foreignId) {
          throw new Error("foreign listing body returned");
        }
      } else {
        assert(
          [403, 404].includes(cross.res.status),
          `unexpected cross status ${cross.res.status}`,
        );
      }
      pass("cross-tenant listing isolation");
    } catch (e) {
      fail("cross-tenant listing isolation", e);
    }

    try {
      const adminAsDealer = await req("/api/admin/features", { jar: auraJar });
      assert(
        adminAsDealer.res.status === 403 ||
          adminAsDealer.res.status === 307 ||
          adminAsDealer.res.status === 302,
        `dealer must not access admin, got ${adminAsDealer.res.status}`,
      );
      pass("dealer blocked from super-admin APIs");
    } catch (e) {
      fail("dealer blocked from super-admin APIs", e);
    }
  }

  // 6. Login rate limit (dedicated email — does not lock demo dealers)
  try {
    let hit429 = false;
    for (let i = 0; i < 25; i++) {
      const { res } = await req("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({
          email: `ratelimit-${i % 3}@example.invalid`,
          password: "x",
        }),
      });
      // Hit the same email repeatedly after warm-up
      if (i >= 3) {
        const hammer = await req("/api/auth/login", {
          method: "POST",
          body: JSON.stringify({
            email: "ratelimit-hammer@example.invalid",
            password: "x",
          }),
        });
        if (hammer.res.status === 429) {
          hit429 = true;
          assert(hammer.res.headers.get("retry-after"), "Retry-After missing");
          break;
        }
      }
      if (res.status === 429) {
        hit429 = true;
        assert(res.headers.get("retry-after"), "Retry-After missing");
        break;
      }
    }
    assert(hit429, "expected login 429 within hammer attempts");
    pass("login rate limit 429");
  } catch (e) {
    fail("login rate limit 429", e);
  }

  // 6. Password reset rate-limit endpoint exists
  try {
    const { res } = await req("/api/auth/password-reset", {
      method: "POST",
      body: JSON.stringify({ email: "nobody@example.com" }),
    });
    assert(res.status === 200 || res.status === 429, `password-reset ${res.status}`);
    pass("password-reset endpoint");
  } catch (e) {
    fail("password-reset endpoint", e);
  }

  // 7. Expired / bogus session
  try {
    const jar: Jar = new Map([["sambhal_session", "deadbeef".repeat(8)]]);
    const { res } = await req("/api/auth/me", { jar });
    assert(
      res.status === 401 || res.status === 200,
      `me status ${res.status}`,
    );
    if (res.status === 200) {
      const body = (await req("/api/auth/me", { jar })).json as { user?: unknown };
      // Some implementations return null user with 200
      assert(!body.user, "bogus session should not resolve user");
    }
    pass("bogus session rejected");
  } catch (e) {
    fail("bogus session rejected", e);
  }

  console.log("\n---");
  if (failures.length) {
    console.error(`${failures.length} failure(s)`);
    process.exit(1);
  }
  console.log("All Phase 9B security checks passed");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
