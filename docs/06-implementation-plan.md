# Phased Implementation Plan

Each phase ends with lint, type-check, the relevant automated tests and a build.

| Phase | Deliverables | Verification |
|---|---|---|
| 1 — Foundation | Next.js + Tailwind design tokens, fonts, layout shells (mobile bottom nav, desktop top bar); migrations for reference data, profiles, auth trigger, RLS helpers; postgres.js role-scoped data layer; Supabase auth (sign up, sign in, magic link, callback, sign out); settings shell; error/not-found pages. | Unit tests (validation, redirects); DB tests (migrations apply, profile trigger, RLS for profiles). |
| 2 — Community locations | Location schema, aliases, external ids, submissions; normalisation + duplicate scoring; create-location flow with map picker and live duplicate check; location profile page; geographic search; reports + suggested edits + moderation foundations (roles, audit log). | Unit: normalisation & scoring examples. DB: create, block duplicate, allow branch, 8-way concurrent create, exclusion constraint, RLS. |
| 3 — Contributions | Upload pipeline (client compression, server validation, WebP renditions, EXIF removal); photo posts; reviews with sub-ratings, edit/delete; spending reports; rating aggregation triggers; public profiles. | Unit: file sniffing, image pipeline strips GPS. DB: review lifecycle, multi-visit aggregation, ownership RLS. |
| 4 — Discovery | Homepage sections from real queries; feed with cursor pagination; search with FTS + trigram + filters; budget discovery; map view with bbox loading. | DB: search fuzzy matches, filters, budget maths and insufficient-data handling. |
| 5 — Engagement | Saves, collections (public/private, shareable), follows + following feed, helpful votes (one per user), share sheet, "Been there" visits, achievements from real activity. | DB: vote uniqueness, private collection invisibility, follow rules. |
| 6 — Hardening | Rate limits, origin checks, security headers/CSP, moderation dashboard (reports, edits, duplicates, merge, users, appeals, audit), account export/deletion, SEO (metadata, OG images, JSON-LD, sitemap, robots), accessibility pass, E2E across mobile/tablet/desktop. | Full test suite, E2E + axe, production build. |

Development seed data (`scripts/seed-dev.mjs`) is clearly marked: seed accounts are
named `dev_seed_*` (emails `@example.invalid`), every seed text begins with "[DEV SEED]", and seed images are
generated abstract colour fields labelled "DEV SEED". The script refuses to run when
`NODE_ENV=production` or when the database URL points at a non-local host unless
`ALLOW_DEV_SEED=1` is set.
