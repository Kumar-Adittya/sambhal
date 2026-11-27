# Prisma database (Postgres)

Use this path when you have a real Postgres `DATABASE_URL` (local Docker, Cursor Apps, Supabase, etc.).

The Next.js demo (`npm run dev`) still uses **PGlite** when `DATABASE_URL` is unset and does not require Prisma.

## Setup

```bash
cp .env.example .env
# edit DATABASE_URL

npm install
npx prisma migrate deploy   # apply prisma/migrations/*
npx prisma db seed          # 3 dummy clients
# or: npm run db:setup
```

## Dummy clients seeded

| Slug | Business | City | Microsite |
|---|---|---|---|
| `aura-estates` | Aura Estates | Mumbai | Luxury |
| `nestfind` | NestFind Realty | Pune | Marketplace |
| `sharma-properties` | Sharma Properties | Delhi | Professional |

Each client gets: profile, WhatsApp config, published microsite, 3 listings, a hot lead, visit, callback, campaign, and Property / Microsite / Visiting card QR rows.

## Commands

| Command | Purpose |
|---|---|
| `npx prisma migrate dev --name <name>` | Create + apply a new migration (dev) |
| `npx prisma migrate deploy` | Apply migrations (CI / prod) |
| `npx prisma db seed` | Seed / skip-existing 3 clients |
| `npx prisma studio` | Browse data in the browser |
| `npx prisma generate` | Regenerate client after schema edits |

## Schema source

- Contract: `prisma/schema.prisma`
- SQL migrations: `prisma/migrations/`
- Seed: `prisma/seed.ts`

The older `migrations/*.sql` files remain for the PGlite / legacy `scripts/migrate.mjs` path. Prefer **one** migrate path per database: either Prisma **or** the SQL folder — do not apply both blindly to the same empty DB (table names overlap).
