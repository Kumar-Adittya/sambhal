/**
 * Build the detailed, non-technical, navigation-wise feature guide PDF
 * with real application screenshots.
 *
 * Prerequisite: doc/screenshots/*.png from capture-feature-guide-screens.ts
 * Run: npx tsx scripts/generate-visual-feature-guide.ts
 */
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { jsPDF } from "jspdf";

const TODAY = "1 December 2026";
const DOC = join(process.cwd(), "doc");
const SHOTS = join(DOC, "screenshots");
const JPEG_DIR = join(SHOTS, "jpeg");

type PageGuide = {
  id: string;
  nav: string;
  title: string;
  who: string;
  what: string;
  how: string[];
  tips: string[];
  status: "Available now" | "Needs plan / setup" | "Coming later";
  pending?: string;
};

const PAGES: PageGuide[] = [
  {
    id: "00-home",
    nav: "Website → Home (/)",
    title: "Marketing home page",
    who: "Anyone visiting Sambhal on the internet",
    what: "This is the public front door of Sambhal. It introduces the product for property dealers and points visitors to pricing, registration, or sign-in.",
    how: [
      "Read what Sambhal does for dealers in simple language.",
      "Use the top links or buttons to open Pricing, Register, or Login.",
      "No login is required on this page.",
    ],
    tips: ["Share this page with a new dealer who has never used Sambhal."],
    status: "Available now",
  },
  {
    id: "00-pricing",
    nav: "Website → Pricing (/pricing)",
    title: "Pricing plans",
    who: "Dealers comparing packages before buying",
    what: "Shows plan options. Each plan unlocks different modules such as WhatsApp, Ads, or portal distribution.",
    how: [
      "Compare which modules you need (leads, WhatsApp, ads, portals).",
      "Choose a plan and continue to registration, or upgrade later from Billing.",
      "Meta advertising spend is billed by Meta to your ad account — not collected by Sambhal as ad budget.",
    ],
    tips: ["If you already have an account, upgrade from Portal → Billing."],
    status: "Available now",
  },
  {
    id: "00-register",
    nav: "Website → Register (/register)",
    title: "Create a dealer account",
    who: "New property dealers joining Sambhal",
    what: "A short form to create your agency account so you can log in to the dealer portal.",
    how: [
      "Enter your business name, email, and password.",
      "Submit the form to create the account.",
      "Sign in and complete Onboarding inside the portal.",
    ],
    tips: ["Use a business email you check daily."],
    status: "Available now",
  },
  {
    id: "00-login",
    nav: "Website → Login (/login)",
    title: "Sign in",
    who: "Existing dealers and Super Admins",
    what: "Secure sign-in page. Dealers land in the portal; Super Admins land in the admin console.",
    how: ["Enter email and password.", "Click Sign in.", "If details are wrong, correct them and try again."],
    tips: ["Demo dealer: meera@auraestates.in / demo1234. Demo admin: admin@sambhalhub.in / admin1234."],
    status: "Available now",
  },
  {
    id: "00-microsite-public",
    nav: "Public microsite (/site/your-brand)",
    title: "Your public property website",
    who: "Buyers and enquirers (no login)",
    what: "Each dealer gets a public mini-website showing listings and an enquiry form. Enquiries become leads in your CRM automatically.",
    how: [
      "Visitors browse featured properties.",
      "They submit name, phone, and message.",
      "You see the enquiry under Portal → Leads with source microsite.",
    ],
    tips: ["Customise under Portal → Microsite. Custom own-domain setup is still planned."],
    status: "Available now",
    pending: "Automatic custom domain (your own .com) is planned — today you share the /site/… link.",
  },
  {
    id: "01-dashboard",
    nav: "Left menu → Overview → Dashboard",
    title: "Dealer dashboard",
    who: "Dealer admin after login",
    what: "Your daily home screen. It summarises open work — leads, follow-ups, visits — and shortcuts into main modules.",
    how: [
      "Glance at counts and recent activity.",
      "Click any card or left-menu item to jump into that module.",
      "Use the left sidebar groups: Overview, Inventory, Growth, Insights, Workspace.",
    ],
    tips: ["Start every morning here, then open Smart follow-ups."],
    status: "Available now",
  },
  {
    id: "02-inbox",
    nav: "Left menu → Overview → WhatsApp inbox",
    title: "WhatsApp inbox",
    who: "Sales desk staff handling chats",
    what: "All WhatsApp conversations with buyers in one place. The bot can answer first; a human can take over any time.",
    how: [
      "Open a conversation from the list.",
      "Read buyer messages and bot replies.",
      "Take over when a human should reply; release back to the bot when done.",
    ],
    tips: ["Needs WhatsApp on your plan and a connected WhatsApp Business number."],
    status: "Needs plan / setup",
    pending: "Live WhatsApp Cloud API + Meta approval required for production messaging beyond test numbers.",
  },
  {
    id: "03-whatsapp-setup",
    nav: "Left menu → Overview → WhatsApp setup",
    title: "Connect WhatsApp Business",
    who: "Dealer admin configuring messaging",
    what: "Connect your official WhatsApp Business credentials. Tokens are stored encrypted.",
    how: [
      "Confirm your plan includes WhatsApp.",
      "Enter Phone Number ID / WABA details from Meta.",
      "Test connection until status shows Connected.",
      "Demo mode stays simulated — it will not send real WhatsApp messages.",
    ],
    tips: ["If locked, request a plan upgrade from Billing."],
    status: "Needs plan / setup",
  },
  {
    id: "04-leads",
    nav: "Left menu → Overview → Leads",
    title: "Leads (enquiry CRM)",
    who: "Everyone on the sales desk",
    what: "Master list of all enquiries — microsite, WhatsApp, ads, portals, and manual entry.",
    how: [
      "Scan the list; search for a buyer.",
      "Open a lead to see history, notes, visits, and messages.",
      "Update status as you progress.",
      "Add follow-ups, visits, or quotations from the lead.",
    ],
    tips: ["No AI hot/warm lead scoring in V1 — use operational status and follow-ups."],
    status: "Available now",
  },
  {
    id: "05-follow-ups",
    nav: "Left menu → Overview → Smart follow-ups",
    title: "Smart follow-ups",
    who: "Agents prioritising daily calls",
    what: "A priority list of who needs attention today — based on CRM activity.",
    how: ["Open the list at the start of the day.", "Call or message the top items first.", "Mark outcomes so the list stays fresh."],
    tips: ["Pair with WhatsApp inbox for faster replies."],
    status: "Available now",
  },
  {
    id: "06-visits",
    nav: "Left menu → Overview → Site visits",
    title: "Site visits",
    who: "Agents scheduling property showings",
    what: "Plan and track physical site visits with buyers — date, property, outcome.",
    how: [
      "Create a visit linked to a lead and property.",
      "Record whether the buyer came and what they said.",
      "Use outcomes to decide next steps.",
    ],
    tips: ["Always link visits to the correct lead."],
    status: "Available now",
  },
  {
    id: "07-callbacks",
    nav: "Left menu → Overview → Callbacks",
    title: "Callbacks",
    who: "Desk handling “please call me” requests",
    what: "Queue of people who asked for a callback so return calls are not missed.",
    how: ["Open pending callbacks.", "Call the buyer and mark completed or reschedule.", "Add a short note for the next agent."],
    tips: ["Clear callbacks every evening."],
    status: "Available now",
  },
  {
    id: "08-properties",
    nav: "Left menu → Inventory → Properties",
    title: "Property inventory",
    who: "Dealer staff managing listings",
    what: "Your source of truth for sale/rent stock. The WhatsApp bot and microsite read prices from here.",
    how: [
      "Add a property with accurate price and status.",
      "Edit when price or availability changes.",
      "Import many rows via CSV if your plan includes CSV import.",
    ],
    tips: ["Keep sold/rented units marked unavailable."],
    status: "Available now",
  },
  {
    id: "09-brands",
    nav: "Left menu → Inventory → Brands & projects",
    title: "Brands & projects",
    who: "Dealers handling multiple builder brands",
    what: "Organises work as Brand → Project → Properties so multi-brand agencies do not mix inventory.",
    how: ["Create a brand.", "Add projects under that brand.", "Attach properties to the right project."],
    tips: ["Requires multi-brand on your plan."],
    status: "Needs plan / setup",
  },
  {
    id: "10-integrations",
    nav: "Left menu → Inventory → Integrations",
    title: "Portal integrations",
    who: "Dealers distributing listings to 99acres, Housing, Magicbricks, etc.",
    what: "Connect listing portals and manage how leads come back. Demo mode simulates; live publish needs official portal access.",
    how: [
      "Open Integrations when your plan includes portal modules.",
      "Follow each portal’s connection steps.",
      "Treat Demo as practice — it does not mean your listing is live yet.",
    ],
    tips: ["Use Portal onboarding for a guided checklist of blockers."],
    status: "Needs plan / setup",
    pending: "Most live portal APIs still need partner credentials and certification.",
  },
  {
    id: "11-portal-onboarding",
    nav: "Left menu → Inventory → Portal onboarding",
    title: "Portal onboarding wizard",
    who: "Dealer admin preparing portal go-live",
    what: "Step-by-step checklist explaining what is ready vs blocked for each listing portal.",
    how: ["Walk through each portal card.", "Note missing API access.", "Share blockers with your Sambhal operator."],
    tips: ["Do not promise “live on all portals” until this wizard shows ready."],
    status: "Needs plan / setup",
  },
  {
    id: "12-distribution",
    nav: "Left menu → Inventory → Distribution",
    title: "Listing distribution",
    who: "Staff publishing selected properties outward",
    what: "Choose which listings go to which connected portals and monitor publish status.",
    how: ["Select properties to distribute.", "Pick target portals.", "Review job status / errors."],
    tips: ["Demo distribution jobs are simulated."],
    status: "Needs plan / setup",
  },
  {
    id: "13-quotations",
    nav: "Left menu → Inventory → Quotations",
    title: "Quotations",
    who: "Sales team sending price offers",
    what: "Create professional price quotations for buyers tied to properties and leads.",
    how: ["Start a new quotation from a lead or property.", "Review amounts and terms.", "Share with the buyer."],
    tips: ["Update inventory prices before generating quotes."],
    status: "Available now",
  },
  {
    id: "14-compare",
    nav: "Left menu → Inventory → Comparisons",
    title: "Property comparisons",
    who: "Agents helping buyers choose between options",
    what: "Build side-by-side comparison links so buyers can see differences clearly.",
    how: ["Pick two or more properties.", "Generate a comparison share link.", "Send the link on WhatsApp or email."],
    tips: ["Useful after a site visit when the buyer is undecided."],
    status: "Available now",
  },
  {
    id: "15-brochures",
    nav: "Left menu → Inventory → Brochures",
    title: "Brochures",
    who: "Marketing / sales preparing shareable property packs",
    what: "Generate brochure-style collateral from your listings for sharing with buyers.",
    how: ["Select properties or a project.", "Generate the brochure.", "Download or share the link."],
    tips: ["Keep photos and descriptions updated in inventory first."],
    status: "Available now",
  },
  {
    id: "16-microsite",
    nav: "Left menu → Growth → Microsite",
    title: "Microsite settings",
    who: "Dealer admin managing the public website",
    what: "Control branding, contact info, featured listings, and the public /site/… page buyers see.",
    how: ["Update phone, WhatsApp, and address.", "Choose featured properties.", "Preview and share the public link."],
    tips: ["Put the microsite link on visiting cards and QR posters."],
    status: "Available now",
    pending: "Own custom domain automation is planned.",
  },
  {
    id: "17-campaigns",
    nav: "Left menu → Growth → Campaigns",
    title: "WhatsApp campaigns",
    who: "Marketing running bulk template messages",
    what: "Send approved WhatsApp template campaigns to selected lead lists (when entitled).",
    how: ["Pick audience and template.", "Review before send.", "In demo, sends are simulated."],
    tips: ["Respect opt-outs. Requires WhatsApp campaigns on plan."],
    status: "Needs plan / setup",
  },
  {
    id: "18-ads",
    nav: "Left menu → Growth → Ads manager",
    title: "Ads manager (Facebook & Instagram)",
    who: "Dealer running Meta ads for housing leads",
    what: "Connect Meta, create housing-compliant campaigns, review before publish, and pull performance. Demo campaigns never spend money.",
    how: [
      "Connect Meta when entitled.",
      "Create campaign / ad set / creative with Housing special category rules.",
      "Review carefully; confirm publish only when ready.",
      "Meta bills your Ad Account directly.",
      "Lead form leads flow into CRM with campaign attribution.",
    ],
    tips: ["Production needs Meta App Review and a real Ad Account."],
    status: "Needs plan / setup",
    pending: "Full live paid E2E, richer Meta preview, and some carousel paths are still pending.",
  },
  {
    id: "19-qr",
    nav: "Left menu → Growth → QR codes",
    title: "QR codes",
    who: "Field / offline marketing",
    what: "Create QR posters that open your microsite or listing pages so offline walk-ins become digital leads.",
    how: ["Generate a QR for microsite or a property.", "Print and place at site / office.", "Scan to verify the landing page."],
    tips: ["Pair QR with a clear call-to-action."],
    status: "Available now",
  },
  {
    id: "20-automations",
    nav: "Left menu → Growth → Automations",
    title: "Automations",
    who: "Dealer admin reducing manual follow-up work",
    what: "Rule-based reminders and jobs that run in the background.",
    how: ["Enable rules that match your process.", "Monitor that jobs complete.", "Adjust if agents get too many or too few nudges."],
    tips: ["Requires automations on your plan."],
    status: "Needs plan / setup",
  },
  {
    id: "21-reports",
    nav: "Left menu → Insights → Reports",
    title: "Reports",
    who: "Owners reviewing business performance",
    what: "Operational reports on leads and pipeline activity for your agency only.",
    how: ["Open Reports weekly/monthly.", "Use numbers to coach the team.", "Export or screenshot for partners if needed."],
    tips: ["Other dealers’ data is never mixed with yours."],
    status: "Available now",
  },
  {
    id: "22-portal-analytics",
    nav: "Left menu → Insights → Portal analytics",
    title: "Portal analytics",
    who: "Dealers measuring listing-portal performance",
    what: "Analytics for portal distribution when portal integrations are enabled.",
    how: ["Review publish / lead metrics per portal.", "Spot portals that bring quality enquiries."],
    tips: ["Meaningful only after live portal connections exist."],
    status: "Needs plan / setup",
  },
  {
    id: "23-sync-monitor",
    nav: "Left menu → Insights → Sync monitor",
    title: "Sync monitor",
    who: "Ops checking whether portal jobs succeeded",
    what: "Health view for sync/publish jobs — successes, failures, retries.",
    how: ["Look for failed jobs.", "Retry or fix credentials when sync fails.", "Escalate partner API issues via onboarding."],
    tips: ["Check this after any bulk distribution."],
    status: "Needs plan / setup",
  },
  {
    id: "24-billing",
    nav: "Left menu → Workspace → Billing",
    title: "Billing & subscription",
    who: "Dealer admin managing the plan",
    what: "See your current plan and request an upgrade. Cash/UPI/bank payments are verified by Super Admin before modules unlock.",
    how: [
      "Review current plan and feature locks.",
      "Submit an upgrade request.",
      "Pay as instructed.",
      "Wait for Super Admin verification — then WhatsApp/Ads/Portals unlock.",
    ],
    tips: ["Requests never auto-activate features."],
    status: "Available now",
  },
  {
    id: "25-onboarding",
    nav: "Left menu → Workspace → Onboarding",
    title: "Dealer onboarding checklist",
    who: "New dealers in the first week",
    what: "Guided checklist to finish setup — profile, inventory, microsite, and optional integrations.",
    how: ["Complete each step in order.", "Mark items done as you finish.", "Return here until your workspace is ready."],
    tips: ["Do not skip accurate inventory."],
    status: "Available now",
  },
  {
    id: "26-settings",
    nav: "Left menu → Workspace → Settings",
    title: "Workspace settings",
    who: "Dealer admin",
    what: "Account preferences and workspace configuration for your agency.",
    how: [
      "Update business profile details.",
      "Review workspace preferences on this screen.",
      "Sign out from the account menu on a shared computer.",
    ],
    tips: ["Keep phone numbers consistent with the microsite."],
    status: "Available now",
  },
  {
    id: "30-admin",
    nav: "Super Admin → Home (/admin)",
    title: "Super Admin home",
    who: "Sambhal platform operators only",
    what: "Platform control centre to oversee dealer accounts (not a normal dealer screen).",
    how: ["Sign in with Super Admin credentials.", "Review dealers overview.", "Jump to Billing, Subscription requests, or Entitlements."],
    tips: ["Dealers do not need this for daily sales work."],
    status: "Available now",
  },
  {
    id: "31-admin-billing",
    nav: "Super Admin → Billing console",
    title: "Billing console",
    who: "Platform finance / ops",
    what: "Record and review payments related to dealer subscriptions.",
    how: ["Find the dealer payment.", "Record UPI/Bank/Cash verification details.", "Keep notes for audit."],
    tips: ["Always verify money received before approving upgrades."],
    status: "Available now",
  },
  {
    id: "32-admin-subscriptions",
    nav: "Super Admin → Sub requests",
    title: "Subscription requests",
    who: "Platform ops approving dealer upgrades",
    what: "Queue of dealer plan requests. Approve only after payment verification.",
    how: ["Open pending requests.", "Confirm payment in Billing console.", "Approve or reject with a clear reason."],
    tips: ["Approval unlocks entitled modules for that dealer only."],
    status: "Available now",
  },
  {
    id: "33-admin-entitlements",
    nav: "Super Admin → Entitlements",
    title: "Feature entitlements",
    who: "Platform ops controlling which modules a dealer can use",
    what: "Matrix of feature switches (WhatsApp, Ads, Portals, limits) per dealer account.",
    how: ["Select the dealer.", "Enable only features included in their paid plan.", "Save and ask the dealer to refresh."],
    tips: ["Document why a temporary pilot feature was enabled."],
    status: "Available now",
  },
];

async function ensureJpeg(id: string): Promise<string | null> {
  const src = join(SHOTS, `${id}.png`);
  if (!existsSync(src)) return null;
  mkdirSync(JPEG_DIR, { recursive: true });
  const dest = join(JPEG_DIR, `${id}.jpg`);
  await sharp(src).resize({ width: 1200, withoutEnlargement: true }).jpeg({ quality: 70 }).toFile(dest);
  return dest;
}

function writeMarkdown() {
  const lines: string[] = [
    "# Sambhal visual feature guide (page by page)",
    "",
    `_Updated ${TODAY}. Written for non-technical dealers and partners._`,
    "",
    "Each section matches a real screen. Open the screenshot, then read what it does and how to use it.",
    "",
    "## Status legend",
    "",
    "- **Available now** — ready to use",
    "- **Needs plan / setup** — built; needs subscription and/or Meta/portal credentials",
    "- **Coming later / pending** — called out under each page where relevant",
    "",
    "## Left menu map",
    "",
    "1. **Overview** — Dashboard, WhatsApp, Leads, Follow-ups, Visits, Callbacks",
    "2. **Inventory** — Properties, Brands, Integrations, Distribution, Quotations, Comparisons, Brochures",
    "3. **Growth** — Microsite, Campaigns, Ads, QR, Automations",
    "4. **Insights** — Reports, Portal analytics, Sync monitor",
    "5. **Workspace** — Billing, Onboarding, Settings",
    "6. **Super Admin** — platform staff only",
    "",
  ];
  for (const g of PAGES) {
    lines.push(`## ${g.title}`);
    lines.push("");
    lines.push(`**Menu path:** ${g.nav}  `);
    lines.push(`**Who uses it:** ${g.who}  `);
    lines.push(`**Status:** ${g.status}`);
    lines.push("");
    if (existsSync(join(SHOTS, `${g.id}.png`))) {
      lines.push(`![${g.title}](screenshots/${g.id}.png)`);
      lines.push("");
    }
    lines.push("### What this page is for");
    lines.push("");
    lines.push(g.what);
    lines.push("");
    lines.push("### How to use it");
    lines.push("");
    for (const s of g.how) lines.push(`1. ${s}`);
    lines.push("");
    if (g.tips.length) {
      lines.push("### Helpful tips");
      lines.push("");
      for (const t of g.tips) lines.push(`- ${t}`);
      lines.push("");
    }
    if (g.pending) {
      lines.push(`> **Still planned / setup needed:** ${g.pending}`);
      lines.push("");
    }
  }
  lines.push("## Planned and pending (all documents)");
  lines.push("");
  lines.push("- Meta App Review + live paid Ads E2E");
  lines.push("- WhatsApp Cloud API beyond test numbers");
  lines.push("- Official listing-portal APIs after partner certification");
  lines.push("- Custom microsite domains");
  lines.push("- Richer Meta ad preview / full carousel publish");
  lines.push("- EdTech / Fitness / Events verticals — not in this product");
  lines.push("- AI hot/warm lead scoring — intentionally not in V1");
  lines.push("");
  writeFileSync(join(DOC, "01-application-feature-guide.md"), lines.join("\n"));
}

async function buildPdf() {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const left = 16;
  const cw = 178;
  let pageNum = 1;

  const footer = () => {
    doc.setFontSize(8);
    doc.setTextColor(110);
    doc.text(`Sambhal visual feature guide  |  ${TODAY}  |  Page ${pageNum}`, left, 289);
    doc.setTextColor(0);
  };

  const addPage = () => {
    footer();
    doc.addPage();
    pageNum += 1;
  };

  const wrap = (text: string, size: number, x: number, y: number, width: number) => {
    doc.setFontSize(size);
    const lines = doc.splitTextToSize(text, width) as string[];
    doc.text(lines, x, y);
    return y + lines.length * (size * 0.4 + 1.2);
  };

  // Cover
  doc.setFillColor(14, 42, 58);
  doc.rect(0, 0, 210, 78, "F");
  doc.setTextColor(255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(24);
  doc.text("SAMBHAL", left, 30);
  doc.setFontSize(13);
  doc.text("Property Dealer Operating System", left, 40);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(12);
  doc.text("Visual Feature Guide — every page, with screenshots", left, 56);
  doc.setTextColor(0);
  let y = 90;
  y = wrap(
    "This guide is for dealers, sales staff, and partners who are not technical. For every important screen you get: where to click, a real screenshot, what it is for, step-by-step use, tips, and anything still planned.",
    11,
    left,
    y,
    cw,
  );
  y += 6;
  y = wrap(`Screenshots captured from the Sambhal demo on ${TODAY}.`, 10, left, y, cw);
  y += 8;
  doc.setFillColor(245, 247, 250);
  doc.roundedRect(left, y, cw, 28, 2, 2, "F");
  wrap(
    "Status: Available now = ready · Needs plan/setup = built but needs subscription or Meta/portal credentials · Pending notes appear on each page.",
    9,
    left + 4,
    y + 8,
    cw - 8,
  );

  // TOC
  addPage();
  y = 20;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.text("Contents — follow the left menu", left, y);
  y += 10;
  doc.setFont("helvetica", "normal");
  for (const g of PAGES) {
    if (y > 275) {
      addPage();
      y = 20;
    }
    y = wrap(`${g.title} — ${g.nav} [${g.status}]`, 9, left, y, cw);
    y += 1;
  }

  let embedded = 0;
  for (const g of PAGES) {
    addPage();
    y = 18;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(14);
    doc.text(g.title, left, y);
    y += 7;
    doc.setFont("helvetica", "normal");
    doc.setTextColor(80);
    y = wrap(`${g.nav}  ·  Who: ${g.who}  ·  Status: ${g.status}`, 9, left, y, cw);
    doc.setTextColor(0);
    y += 2;

    const jpeg = await ensureJpeg(g.id);
    if (jpeg) {
      const dataUrl = `data:image/jpeg;base64,${readFileSync(jpeg).toString("base64")}`;
      const imgH = 92;
      doc.addImage(dataUrl, "JPEG", left, y, cw, imgH, `img-${g.id}`, "NONE");
      embedded += 1;
      y += imgH + 6;
    } else {
      y = wrap("(Screenshot not captured for this screen.)", 10, left, y, cw);
      y += 4;
    }

    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.text("What this page is for", left, y);
    y += 6;
    doc.setFont("helvetica", "normal");
    y = wrap(g.what, 10, left, y, cw);
    y += 4;

    if (y > 250) {
      addPage();
      y = 20;
    }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.text("How to use it", left, y);
    y += 6;
    doc.setFont("helvetica", "normal");
    for (const step of g.how) {
      if (y > 275) {
        addPage();
        y = 20;
      }
      y = wrap(`•  ${step}`, 10, left, y, cw);
    }
    y += 3;

    if (g.tips.length) {
      if (y > 260) {
        addPage();
        y = 20;
      }
      doc.setFont("helvetica", "bold");
      doc.setFontSize(11);
      doc.text("Helpful tips", left, y);
      y += 6;
      doc.setFont("helvetica", "normal");
      for (const tip of g.tips) {
        if (y > 275) {
          addPage();
          y = 20;
        }
        y = wrap(`•  ${tip}`, 10, left, y, cw);
      }
      y += 2;
    }

    if (g.pending) {
      if (y > 260) {
        addPage();
        y = 20;
      }
      doc.setFillColor(255, 248, 230);
      const pendingLines = doc.splitTextToSize(`Still planned / setup needed: ${g.pending}`, cw - 8) as string[];
      const boxH = pendingLines.length * 5 + 8;
      doc.roundedRect(left, y, cw, boxH, 2, 2, "F");
      doc.setFontSize(9);
      doc.text(pendingLines, left + 4, y + 5);
      y += boxH + 4;
    }
  }

  addPage();
  y = 20;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.text("Planned and pending items (must read)", left, y);
  y += 10;
  doc.setFont("helvetica", "normal");
  const pendingAll = [
    "Meta App Review + live paid Ads E2E before claiming production ads.",
    "WhatsApp Cloud API live connection beyond test numbers.",
    "Official listing-portal APIs after partner certification.",
    "Custom microsite domains.",
    "Richer Meta ad preview / full carousel publish.",
    "EdTech / Fitness / Events verticals — not part of this property product.",
    "AI hot/warm lead scoring — intentionally not in V1.",
  ];
  for (const item of pendingAll) {
    y = wrap(`•  ${item}`, 10, left, y, cw);
    y += 2;
  }

  footer();
  const outPath = join(DOC, "01-sambhal-application-feature-guide.pdf");
  const buf = Buffer.from(doc.output("arraybuffer") as ArrayBuffer);
  writeFileSync(outPath, buf);
  console.log(`Wrote ${outPath} (${buf.length} bytes, embedded ${embedded}/${PAGES.length} screenshots, ${pageNum} pages)`);
}

async function main() {
  writeMarkdown();
  await buildPdf();
  console.log("Updated", join(DOC, "01-application-feature-guide.md"));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
