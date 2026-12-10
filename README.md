# BeenThere

**Real places. Real people. Real experiences.**

BeenThere is a community-driven place discovery platform, launching in Accra and Kumasi.
Visitors add places, share original photos, write reviews and report what they actually
spent. Every place has one canonical profile; nobody owns a place.

- Next.js 16 (App Router, server actions) · TypeScript · Tailwind CSS v4
- Supabase Auth · Postgres 16 with PostGIS, pg_trgm, unaccent, btree_gist · Supabase Storage
- Leaflet with OpenStreetMap-compatible tiles · Zod · React Hook Form · sharp
- Vitest (unit + database) · Playwright + axe (end-to-end, accessibility)

## Documentation

| Doc | What's in it |
|---|---|
| [01 Product requirements](docs/01-product-requirements.md) | Scope, user stories, acceptance criteria |
| [02 Architecture](docs/02-architecture.md) | Layers, data access, auth, key trade-offs |
| [03 Database](docs/03-database.md) | Schema, RLS model, functions, rating and spending maths |
| [04 Duplicate prevention](docs/04-duplicate-prevention.md) | Matching rules, concurrency, merges |
| [05 Design system](docs/05-design-system.md) | Pointer to DESIGN.md (the design system) |
| [06 Implementation plan](docs/06-implementation-plan.md) | Phases, dev seed rules |
| [07 Risks and costs](docs/07-risks-and-costs.md) | Technical risks, monthly cost estimates |
| [08 Security assessment](docs/08-security.md) | Threat model, controls, what is tested |
| [09 Deployment](docs/09-deployment.md) | Supabase + Vercel step by step |
| [10 Launch checklist](docs/10-launch-checklist.md) | Before going live |
| [11 Known limitations](docs/11-known-limitations.md) | What isn't done or is deliberately simple |

## Run it locally

You need Node 20.9+ and PostgreSQL 16 with PostGIS 3 (`postgresql-16-postgis-3` on Debian/Ubuntu).
The app talks to Postgres directly, so a local Supabase stack is optional.

```bash
npm install
```

```bash
cp .env.example .env.local
```

Start a local database (creates `beenthere_dev` and `beenthere_test`, applies migrations with a
small local stand-in for Supabase's `auth` schema and roles):

```bash
npm run db:local
```

Load the clearly-labelled development seed (fictional places named "… (dev seed)", accounts
`dev_seed_*`, placeholder images stamped "DEV SEED"):

```bash
npm run db:seed:dev
```

```bash
npm run dev
```

Browsing, search, maps, place pages and budget discovery work without any Supabase project.
**Signing in needs a Supabase project** used for both auth and the database (profiles are
created by a trigger on Supabase's `auth.users`): create a free project, apply the migrations
to it and fill in its URL, keys, JWT secret and `DATABASE_URL` (see [09 Deployment](docs/09-deployment.md)). Uploaded images are stored under `.data/uploads` when `STORAGE_DRIVER=local`.

## Scripts

| Command | Does |
|---|---|
| `npm run lint` / `npm run typecheck` | ESLint, TypeScript |
| `npm test` | Unit tests (domain logic, duplicate scoring, image pipeline) |
| `npm run test:db` | Database tests against `TEST_DATABASE_URL` (resets it): RLS, concurrency, moderation, merges |
| `npm run test:e2e` | Resets an `beenthere_e2e` database, seeds it, builds, runs Playwright (flows, axe, screenshots in `artifacts/screenshots`) |
| `npm run db:migrate` | Applies `supabase/migrations` to `DATABASE_URL` |
| `npm run build` | Production build |

## Project layout

```
supabase/migrations   SQL schema, RLS policies, functions, reference data (Accra, Kumasi)
scripts/              migrate, local DB, dev seed, e2e runner
src/app/              routes (pages, server actions in app/actions, API route handlers)
src/components/       UI components
src/server/           server-only: db client, auth, services (business logic), storage, images
src/lib/              shared: domain logic (pure), validation schemas (Zod)
tests/                unit, db, e2e
```

## Environment variables

All are documented in [`.env.example`](.env.example). Only `NEXT_PUBLIC_*` values reach the
browser; the service-role key, JWT secret and database URL are server-only.
