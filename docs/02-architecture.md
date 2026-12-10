# Architecture

## Overview

```
 Browser (mobile-first React UI, Leaflet map, client image compression)
    │  HTTPS (cookies: Supabase session, SameSite=Lax)
    ▼
 Next.js 16 on Vercel  ──────────────────────────────────────────────┐
  • App Router: server-rendered public pages (SEO)                   │
  • Server Actions: mutations (Zod-validated, origin-checked)         │
  • Route handlers: /api/uploads (image pipeline), /api/map, export   │
  • proxy.ts: refreshes Supabase session cookies                      │
    │                         │                         │             │
    │ postgres.js (pooled)    │ supabase-js (server)    │ jose        │
    ▼                         ▼                         ▼             │
 Supabase Postgres        Supabase Storage          Supabase Auth     │
  PostGIS, pg_trgm,        public bucket "media"     (email+password, │
  unaccent, btree_gist     (server writes only)      magic link)      │
  RLS on every table                                                  │
  SECURITY DEFINER fns for stats, merges, moderation ─────────────────┘
```

## Layers (src/)

| Layer | Path | Responsibility |
|---|---|---|
| Presentation | `app/`, `components/` | Pages, layouts, UI components. No SQL. |
| Actions / handlers | `app/**/actions.ts`, `app/api/**` | Parse input with Zod, resolve viewer, call services, map results to UI state. |
| Business logic | `server/services/` | Location creation, duplicate scoring, reviews, uploads, moderation, budget, search. Framework-free and testable. |
| Data access | `server/db/` | postgres.js client, role-scoped transactions, query modules. |
| Validation | `lib/validation/` | Zod schemas shared by client forms and server. |
| Pure domain | `lib/domain/` | Name normalisation, duplicate scoring, rating maths, money, slugs, cursors. No I/O. |

## Key decisions and trade-offs

**Direct Postgres (postgres.js) instead of PostgREST for data access.**
Duplicate prevention, merges and contributions need multi-statement transactions,
advisory locks and PostGIS/trigram queries. Every request runs in a transaction
that switches to the Supabase `anon` or `authenticated` role and sets
`request.jwt.claims`, so **Supabase RLS still applies to every query** exactly as
it would through PostgREST (`auth.uid()` works unchanged). This also lets the full
data layer, RLS policies and concurrency be tested against plain Postgres + PostGIS.
Trade-off: needs the Supabase connection pooler (transaction mode, port 6543) on
Vercel, and the `DATABASE_URL` secret lives only on the server.

**Identity.** The Supabase session cookie is read by `@supabase/ssr`; the access
token's signature is then verified locally with `jose` (project JWKS for
asymmetric keys, or the legacy JWT secret). The verified `sub` is the only user id
the server trusts. Client-submitted ids, roles, ratings and counts are ignored.
Trade-off: a revoked session stays valid until its access token expires (≤ 1 h).

**Images.** Browser compresses and re-encodes (drops EXIF) → `/api/uploads`
validates magic bytes, decodes with sharp (pixel limit), auto-orients, strips all
metadata, writes three WebP renditions (480/960/1600 px) to Storage, records a
`media_uploads` row. Contributions reference upload ids, which the server checks
belong to the viewer and are unused. We serve our own `srcset` instead of Vercel
Image Optimization to keep costs flat. Storage driver is swappable
(`supabase` for production, `local` filesystem for development/testing).

**Duplicate prevention** is described in `04-duplicate-prevention.md`: server-side
candidate search and scoring inside a city-scoped advisory lock, plus a
PostgreSQL exclusion constraint as the final guarantee.

**Ratings and stats** (averages, counts, cover photo) are recomputed by
`SECURITY DEFINER` triggers in the database, never accepted from clients.

**Rate limiting** uses a small Postgres table + function (fixed windows). No Redis
needed at launch; swappable later.

**Maps**: Leaflet with a configurable OSM-compatible raster tile URL (default
CARTO Voyager, attribution shown). Directions open the visitor's own maps app.

**Caching**: public pages are dynamically rendered (data changes constantly) with
short `Cache-Control` on API GETs; sitemap is cached for 1 h. Images are immutable
(content-addressed by upload id) and cached for a year.

## Request flows

*Create location*: form → `checkDuplicatesAction` (shows candidates live) →
photo uploads → `createLocationAction` → service: rate-limit → transaction as
`authenticated` → `pg_advisory_xact_lock(city)` → re-fetch candidates → score →
blocked / needs-confirmation / insert location + founding post + photos →
exclusion constraint backstop → redirect to `/places/{slug}`.

*Merge*: moderator → `merge_locations()` (SECURITY DEFINER, checks moderator role)
moves posts, photos, spending, visits, saves, collection items, aliases and ids;
marks source `merged` with `merged_into`; writes `location_merges` and
`moderation_actions`. Old URLs 308-redirect to the target.

## Internationalisation readiness

Countries → cities → areas are data, with per-country currency. Categories, photo
categories, facilities and rating dimensions are rows, not enums, so new ones need
no code change. Copy is English for v1; dates and money use `Intl`.
