/**
 * Prisma seed — 3 dummy dealer clients with microsite, listings, leads, visits, QR codes.
 *
 *   npx prisma migrate deploy
 *   npx prisma db seed
 *
 * Or: npm run db:setup
 *
 * Blocked on production-like hosts unless ALLOW_DEMO_SEED=1.
 */
import { PrismaClient, Prisma } from "@prisma/client";

const prisma = new PrismaClient();

function demoBootstrapAllowed() {
  const raw = process.env.ALLOW_DEMO_SEED?.trim().toLowerCase();
  if (raw === "1" || raw === "true" || raw === "yes" || raw === "on") return true;
  if (raw === "0" || raw === "false" || raw === "no" || raw === "off") return false;
  const vercel = process.env.VERCEL_ENV?.trim().toLowerCase();
  const mode = process.env.COMMUNICATIONS_PROVIDER_MODE?.trim().toLowerCase();
  return !(
    process.env.NODE_ENV === "production" ||
    vercel === "production" ||
    vercel === "preview" ||
    mode === "live"
  );
}

const IMG = {
  luxury1: "https://images.unsplash.com/photo-1613490493576-7fde63acd811?w=1200&q=80",
  luxury2: "https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?w=1200&q=80",
  apt1: "https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?w=1200&q=80",
  apt2: "https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?w=1200&q=80",
  villa1: "https://images.unsplash.com/photo-1564013799919-ab600027ffc6?w=1200&q=80",
  office1: "https://images.unsplash.com/photo-1497366216548-37526070297c?w=1200&q=80",
};

type ClientSeed = {
  slug: string;
  business: string;
  owner: string;
  city: string;
  localities: string[];
  template: "luxury" | "marketplace" | "professional";
  primary: string;
  accent: string;
  phone: string;
  email: string;
  description: string;
  heroTitle: string;
  heroSubtitle: string;
  listings: Array<{
    code: string;
    title: string;
    type: string;
    listingType: "buy" | "rent" | "lease";
    category: string;
    locality: string;
    price: number;
    bhk?: number;
    baths?: number;
    area: number;
    images: string[];
    featured?: boolean;
  }>;
};

const CLIENTS: ClientSeed[] = [
  {
    slug: "aura-estates",
    business: "Aura Estates",
    owner: "Meera Kapoor",
    city: "Mumbai",
    localities: ["Bandra", "Worli", "Juhu"],
    template: "luxury",
    primary: "#1A1A1A",
    accent: "#B8956C",
    phone: "910000010001",
    email: "meera@auraestates.in",
    description: "Curated luxury homes across South Mumbai and Bandra.",
    heroTitle: "Homes that feel like quiet luxury",
    heroSubtitle: "Sea-facing apartments, private villas, and signature residences.",
    listings: [
      {
        code: "AE-101",
        title: "Sea-facing 4BHK in Worli",
        type: "Apartment",
        listingType: "buy",
        category: "residential",
        locality: "Worli",
        price: 185000000,
        bhk: 4,
        baths: 4,
        area: 2800,
        images: [IMG.luxury1, IMG.luxury2],
        featured: true,
      },
      {
        code: "AE-102",
        title: "Designer 3BHK in Bandra West",
        type: "Apartment",
        listingType: "buy",
        category: "residential",
        locality: "Bandra",
        price: 92000000,
        bhk: 3,
        baths: 3,
        area: 1650,
        images: [IMG.apt1, IMG.apt2],
        featured: true,
      },
      {
        code: "AE-103",
        title: "Juhu villa with private lawn",
        type: "Villa",
        listingType: "buy",
        category: "residential",
        locality: "Juhu",
        price: 240000000,
        bhk: 5,
        baths: 5,
        area: 4500,
        images: [IMG.villa1],
      },
    ],
  },
  {
    slug: "nestfind",
    business: "NestFind Realty",
    owner: "Arjun Patel",
    city: "Pune",
    localities: ["Baner", "Kharadi", "Koregaon Park"],
    template: "marketplace",
    primary: "#0B3D91",
    accent: "#F5A623",
    phone: "910000010002",
    email: "arjun@nestfind.in",
    description: "Search-first marketplace for buyers and renters across Pune.",
    heroTitle: "Find the right home faster",
    heroSubtitle: "Filter by budget, locality, and BHK — then book a visit in one tap.",
    listings: [
      {
        code: "NF-201",
        title: "Spacious 3BHK in Baner",
        type: "Apartment",
        listingType: "buy",
        category: "residential",
        locality: "Baner",
        price: 14500000,
        bhk: 3,
        baths: 3,
        area: 1450,
        images: [IMG.apt1, IMG.apt2],
        featured: true,
      },
      {
        code: "NF-202",
        title: "2BHK in Kharadi for rent",
        type: "Apartment",
        listingType: "rent",
        category: "residential",
        locality: "Kharadi",
        price: 32000,
        bhk: 2,
        baths: 2,
        area: 980,
        images: [IMG.apt2],
        featured: true,
      },
      {
        code: "NF-203",
        title: "Retail shop in Aundh",
        type: "Shop",
        listingType: "lease",
        category: "commercial",
        locality: "Baner",
        price: 85000,
        area: 650,
        images: [IMG.office1],
      },
    ],
  },
  {
    slug: "sharma-properties",
    business: "Sharma Properties",
    owner: "Rakesh Sharma",
    city: "Delhi",
    localities: ["Dwarka", "Saket", "Gurugram"],
    template: "professional",
    primary: "#0F3D2E",
    accent: "#C45C26",
    phone: "910000010003",
    email: "rakesh@sharmaproperties.in",
    description: "Trusted local dealer for residential and commercial deals in NCR.",
    heroTitle: "Your neighbourhood property expert",
    heroSubtitle: "Honest advice, clear pricing, and end-to-end deal support.",
    listings: [
      {
        code: "SP-301",
        title: "3BHK in Dwarka Sector 12",
        type: "Apartment",
        listingType: "buy",
        category: "residential",
        locality: "Dwarka",
        price: 16500000,
        bhk: 3,
        baths: 3,
        area: 1550,
        images: [IMG.apt1, IMG.luxury2],
        featured: true,
      },
      {
        code: "SP-302",
        title: "Office space in Cyber City",
        type: "Office",
        listingType: "lease",
        category: "commercial",
        locality: "Gurugram",
        price: 320000,
        baths: 2,
        area: 1800,
        images: [IMG.office1],
        featured: true,
      },
      {
        code: "SP-303",
        title: "2BHK rent near Metro",
        type: "Apartment",
        listingType: "rent",
        category: "residential",
        locality: "Dwarka",
        price: 28000,
        bhk: 2,
        baths: 2,
        area: 900,
        images: [IMG.apt2],
      },
    ],
  },
];

async function seedTemplates() {
  await prisma.micrositeTemplate.createMany({
    data: [
      {
        id: "luxury",
        name: "Luxury Real Estate",
        description: "Premium photography-first presentation for high-end inventory",
      },
      {
        id: "marketplace",
        name: "Modern Property Marketplace",
        description: "Search-first marketplace with strong filters",
      },
      {
        id: "professional",
        name: "Professional Property Dealer",
        description: "Business-focused local expertise layout",
      },
    ],
    skipDuplicates: true,
  });
}

async function seedClient(client: ClientSeed) {
  const existing = await prisma.account.findUnique({ where: { slug: client.slug } });
  if (existing) {
    console.log(`skip existing client: ${client.slug}`);
    return existing.id;
  }

  const account = await prisma.account.create({
    data: {
      slug: client.slug,
      productName: "Sambhal Property",
      status: "active",
      ownerEmail: client.email,
      isDemo: true,
      subscriptionPlan: "growth",
      profile: {
        create: {
          businessName: client.business,
          ownerName: client.owner,
          mobile: client.phone,
          whatsappNumber: client.phone,
          email: client.email,
          businessAddress: `${client.business}, ${client.city}`,
          city: client.city,
          description: client.description,
          onboardingStep: 6,
          onboardingCompleted: true,
          mapsUrl: `https://maps.google.com/?q=${encodeURIComponent(client.city)}`,
        },
      },
      config: {
        create: {
          businessType: "agency",
          propertySegments: ["residential", "commercial"],
          listingIntents: ["buy", "sell", "rent"],
          citiesServed: [client.city],
          localitiesServed: client.localities,
          businessHours: { mon_fri: "10:00-19:00", sat: "10:00-17:00" },
          languages: ["English", "Hindi"],
          categories: ["Apartments", "Villas", "Offices"],
        },
      },
      whatsapp: {
        create: {
          wabaId: "demo-waba",
          phoneNumberId: "demo-phone",
          displayNumber: client.phone,
          connectionStatus: "connected",
          welcomeMessage: `Welcome to ${client.business}. Tell us your budget and preferred locality.`,
        },
      },
      usageCaps: {
        create: {
          maxJobs: 4,
          maxMessagesPerDay: 800,
          estimatedAutomationCostInr: new Prisma.Decimal(4200),
          messagesToday: 37,
        },
      },
      notificationPrefs: { create: {} },
      microsite: {
        create: {
          templateId: client.template,
          primaryColor: client.primary,
          accentColor: client.accent,
          bannerImages: [IMG.luxury1, IMG.apt1, IMG.villa1],
          contactPhone: client.phone,
          contactEmail: client.email,
          contactWhatsapp: client.phone,
          websitePath: client.slug,
          sections: {
            hero: true,
            search: true,
            featured: true,
            latest: true,
            localities: true,
            categories: true,
            about: true,
            why: true,
            testimonials: true,
            contact: true,
            maps: true,
          },
          heroTitle: client.heroTitle,
          heroSubtitle: client.heroSubtitle,
          aboutText: client.description,
          whyChooseUs: [
            "Verified listings only",
            "WhatsApp-first responses",
            "Site visits scheduled same day",
            "Transparent quotations",
          ],
          testimonials: [
            {
              name: "Ananya R.",
              text: "Got three matching flats within an hour on WhatsApp.",
              city: client.city,
            },
            {
              name: "Vikram S.",
              text: "Site visit and quotation were handled smoothly.",
              city: client.city,
            },
          ],
          seoTitle: `${client.business} | Properties in ${client.city}`,
          seoDescription: `Browse verified properties from ${client.business} in ${client.city}.`,
          published: true,
        },
      },
    },
  });

  const listingIds: string[] = [];
  for (const row of client.listings) {
    const listing = await prisma.listing.create({
      data: {
        accountId: account.id,
        propertyCode: row.code,
        title: row.title,
        propertyType: row.type,
        listingType: row.listingType,
        category: row.category,
        city: client.city,
        locality: row.locality,
        address: `${row.locality}, ${client.city}`,
        price: new Prisma.Decimal(row.price),
        bhk: row.bhk != null ? new Prisma.Decimal(row.bhk) : null,
        bathrooms: row.baths != null ? new Prisma.Decimal(row.baths) : null,
        area: new Prisma.Decimal(row.area),
        areaUnit: "sqft",
        images: row.images,
        amenities: ["Parking", "Security"],
        description: `${row.title} listed by ${client.business}.`,
        availability: "available",
        featured: Boolean(row.featured),
        source: "manual",
        active: true,
      },
    });
    listingIds.push(listing.id);
  }

  const lead = await prisma.lead.create({
    data: {
      accountId: account.id,
      name: `Priya ${client.city}`,
      mobile: "910000030005",
      whatsappNumber: "910000030005",
      email: `priya.${client.slug}@example.com`,
      preferredLocation: client.localities[0],
      budgetMax: new Prisma.Decimal(client.listings[0]?.price || 5000000),
      intent: "buy",
      listingId: listingIds[0],
      source: "website",
      status: "interested",
      priority: "high",
      score: 78,
      scoreLabel: "hot",
      scoreExplanation: "Budget fit + locality match + WhatsApp engagement",
      consent: true,
      message: `Looking for homes in ${client.localities[0]}`,
    },
  });

  await prisma.visit.create({
    data: {
      accountId: account.id,
      listingId: listingIds[0],
      leadId: lead.id,
      customerName: lead.name,
      customerPhone: lead.mobile,
      scheduledAt: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000),
      status: "scheduled",
      visitorsCount: 2,
      notes: "Demo site visit from Prisma seed",
    },
  });

  await prisma.callbackRequest.create({
    data: {
      accountId: account.id,
      leadId: lead.id,
      customerName: lead.name,
      phone: lead.mobile,
      preferredAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      query: "Need a quick callback about pricing",
      status: "pending",
    },
  });

  await prisma.marketingCampaign.create({
    data: {
      accountId: account.id,
      name: `${client.city} Spring Homes`,
      source: "facebook",
      medium: "cpc",
      campaignKey: `${client.slug}-spring`,
      listingId: listingIds[0],
      landingPath: `/site/${client.slug}`,
      spendInr: new Prisma.Decimal(25000),
    },
  });

  // Property + microsite + visiting card QR samples
  if (listingIds[0]) {
    await prisma.propertyQrCode.create({
      data: {
        accountId: account.id,
        listingId: listingIds[0],
        kind: "property",
        templateId: "classic",
        targetUrl: `/site/${client.slug}/property/${listingIds[0]}`,
        scanCount: 12,
        enquiryCount: 2,
      },
    });
  }
  await prisma.propertyQrCode.create({
    data: {
      accountId: account.id,
      kind: "microsite",
      templateId: "board",
      targetUrl: `/site/${client.slug}`,
      scanCount: 40,
      enquiryCount: 5,
    },
  });
  await prisma.propertyQrCode.create({
    data: {
      accountId: account.id,
      kind: "visiting_card",
      templateId: "card",
      targetUrl: `/site/${client.slug}`,
      scanCount: 8,
      enquiryCount: 1,
    },
  });

  console.log(`seeded client: ${client.slug} (${listingIds.length} listings)`);
  return account.id;
}

async function main() {
  if (!process.env.DATABASE_URL?.trim()) {
    throw new Error(
      "DATABASE_URL is required for Prisma seed. Example: postgresql://postgres:postgres@localhost:5432/sambhal",
    );
  }
  if (!demoBootstrapAllowed()) {
    throw new Error(
      "demo_seed_blocked_on_production_like_host (set ALLOW_DEMO_SEED=1 to override)",
    );
  }

  console.log("Seeding microsite templates…");
  await seedTemplates();

  console.log("Seeding 3 dummy clients…");
  for (const client of CLIENTS) {
    await seedClient(client);
  }

  const count = await prisma.account.count({ where: { isDemo: true } });
  console.log(`Done. Demo accounts in DB: ${count}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
