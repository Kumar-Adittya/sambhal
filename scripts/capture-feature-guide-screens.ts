/**
 * Capture viewport screenshots for the non-technical feature guide.
 * Requires the Next.js demo server on BASE_URL (default http://127.0.0.1:3847).
 *
 *   npx playwright install chromium
 *   npx tsx scripts/capture-feature-guide-screens.ts
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium, type Page } from "playwright";

const BASE = process.env.BASE_URL || "http://127.0.0.1:3847";
const OUT = join(process.cwd(), "doc/screenshots");

type Shot = {
  id: string;
  path: string;
  title: string;
  role: "public" | "dealer" | "admin";
};

const PUBLIC: Shot[] = [
  { id: "00-home", path: "/", title: "Marketing home", role: "public" },
  { id: "00-pricing", path: "/pricing", title: "Pricing plans", role: "public" },
  { id: "00-register", path: "/register", title: "Dealer registration", role: "public" },
  { id: "00-login", path: "/login", title: "Sign in", role: "public" },
];

const DEALER: Shot[] = [
  { id: "01-dashboard", path: "/portal", title: "Dealer dashboard", role: "dealer" },
  { id: "02-inbox", path: "/portal/inbox", title: "WhatsApp inbox", role: "dealer" },
  { id: "03-whatsapp-setup", path: "/portal/whatsapp", title: "WhatsApp setup", role: "dealer" },
  { id: "04-leads", path: "/portal/leads", title: "Leads", role: "dealer" },
  { id: "05-follow-ups", path: "/portal/follow-ups", title: "Smart follow-ups", role: "dealer" },
  { id: "06-visits", path: "/portal/visits", title: "Site visits", role: "dealer" },
  { id: "07-callbacks", path: "/portal/callbacks", title: "Callbacks", role: "dealer" },
  { id: "08-properties", path: "/portal/properties", title: "Properties inventory", role: "dealer" },
  { id: "09-brands", path: "/portal/brands", title: "Brands & projects", role: "dealer" },
  { id: "10-integrations", path: "/portal/integrations", title: "Portal integrations", role: "dealer" },
  { id: "11-portal-onboarding", path: "/portal/integrations/onboarding", title: "Portal onboarding", role: "dealer" },
  { id: "12-distribution", path: "/portal/distribution", title: "Listing distribution", role: "dealer" },
  { id: "13-quotations", path: "/portal/quotations", title: "Quotations", role: "dealer" },
  { id: "14-compare", path: "/portal/compare", title: "Comparisons", role: "dealer" },
  { id: "15-brochures", path: "/portal/brochures", title: "Brochures", role: "dealer" },
  { id: "16-microsite", path: "/portal/microsite", title: "Microsite settings", role: "dealer" },
  { id: "17-campaigns", path: "/portal/campaigns", title: "WhatsApp campaigns", role: "dealer" },
  { id: "18-ads", path: "/portal/ads", title: "Ads manager", role: "dealer" },
  { id: "19-qr", path: "/portal/qr", title: "QR codes", role: "dealer" },
  { id: "20-automations", path: "/portal/automations", title: "Automations", role: "dealer" },
  { id: "21-reports", path: "/portal/reports", title: "Reports", role: "dealer" },
  { id: "22-portal-analytics", path: "/portal/portal-analytics", title: "Portal analytics", role: "dealer" },
  { id: "23-sync-monitor", path: "/portal/sync-monitor", title: "Sync monitor", role: "dealer" },
  { id: "24-billing", path: "/portal/billing", title: "Billing & plan", role: "dealer" },
  { id: "25-onboarding", path: "/portal/onboarding", title: "Dealer onboarding", role: "dealer" },
  { id: "26-settings", path: "/portal/settings", title: "Workspace settings", role: "dealer" },
];

const ADMIN: Shot[] = [
  { id: "30-admin", path: "/admin", title: "Super Admin home", role: "admin" },
  { id: "31-admin-billing", path: "/admin/billing", title: "Billing console", role: "admin" },
  { id: "32-admin-subscriptions", path: "/admin/subscriptions", title: "Subscription requests", role: "admin" },
  { id: "33-admin-entitlements", path: "/admin/entitlements", title: "Feature entitlements", role: "admin" },
];

async function login(page: Page, email: string, password: string) {
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
  await page.fill('input[name="email"], input[type="email"]', email);
  await page.fill('input[name="password"], input[type="password"]', password);
  await Promise.all([
    page.waitForURL(/\/(portal|admin)/, { timeout: 20000 }).catch(() => null),
    page.click('button[type="submit"]'),
  ]);
  await page.waitForTimeout(800);
}

async function shot(page: Page, item: Shot) {
  const file = join(OUT, `${item.id}.png`);
  await page.goto(`${BASE}${item.path}`, { waitUntil: "networkidle", timeout: 45000 });
  await page.waitForTimeout(700);
  await page.screenshot({ path: file, fullPage: false, type: "png" });
  return { ...item, file: `screenshots/${item.id}.png` };
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
  });
  const page = await context.newPage();
  const manifest: Array<Shot & { file: string }> = [];

  for (const item of PUBLIC) {
    console.log("public", item.path);
    manifest.push(await shot(page, item));
  }

  // Public microsite (Aura Estates slug from seed)
  try {
    console.log("public microsite");
    const micro = await shot(page, {
      id: "00-microsite-public",
      path: "/site/aura-estates",
      title: "Public dealer microsite",
      role: "public",
    });
    manifest.push(micro);
  } catch (e) {
    console.warn("microsite screenshot skipped", e);
  }

  await login(page, "meera@auraestates.in", "demo1234");
  for (const item of DEALER) {
    console.log("dealer", item.path);
    try {
      manifest.push(await shot(page, item));
    } catch (e) {
      console.warn("skip", item.path, e);
    }
  }

  // Property detail if list has a link
  try {
    await page.goto(`${BASE}/portal/properties`, { waitUntil: "networkidle" });
    const href = await page.locator('a[href^="/portal/properties/"]').first().getAttribute("href");
    if (href && !href.endsWith("/new")) {
      manifest.push(
        await shot(page, {
          id: "08b-property-detail",
          path: href,
          title: "Property detail",
          role: "dealer",
        }),
      );
    }
  } catch (e) {
    console.warn("property detail skipped", e);
  }

  await context.clearCookies();
  await login(page, "admin@sambhalhub.in", "admin1234");
  for (const item of ADMIN) {
    console.log("admin", item.path);
    try {
      manifest.push(await shot(page, item));
    } catch (e) {
      console.warn("skip", item.path, e);
    }
  }

  writeFileSync(join(OUT, "manifest.json"), JSON.stringify(manifest, null, 2));
  console.log(`Captured ${manifest.length} screenshots → ${OUT}`);
  await browser.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
