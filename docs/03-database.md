# Database

PostgreSQL 16 on Supabase with `postgis`, `pg_trgm`, `unaccent`, `btree_gist` and `citext`
(installed in the `extensions` schema). Migrations live in `supabase/migrations` and are
applied in filename order by `scripts/migrate.mjs`, which records them in
`bt_schema_migrations`.

| Migration | Contents |
|---|---|
| `…0100_foundation` | Extensions, name normalisation, geography (countries, cities, areas), taxonomy (categories, rating dimensions, photo categories, facilities), profiles, roles, account moderation, new-user trigger |
| `…0200_locations` | Locations, facilities, aliases, external ids, location submissions, normalisation trigger, exclusion constraint |
| `…0300_contributions` | Media uploads, posts, reviews, sub-ratings, spending reports, photos, visits, statistics functions and triggers |
| `…0400_engagement_moderation` | Helpful votes, saves, collections, follows, reports, suggested edits, moderation log, merges, appeals, rate limits |
| `…0500_governance_functions` | Moderator operations (all `SECURITY DEFINER`, all audited) |
| `…0600_rls` | Grants and Row Level Security policies for every table |
| `…0700_reference_data` | Ghana, Accra, Kumasi, 49 neighbourhoods, categories, facilities |
| `…0800_storage` | `media` bucket (public read, WebP only, 3 MB) when the `storage` schema exists |
| `…0900_trending` | `bt_trending` — aggregate trending scores readable by anyone |

## Entities

```
countries ─< cities ─< areas
categories ─< category_rating_dimensions >─ rating_dimensions
profiles (1:1 auth.users) ─ user_roles, account_moderation
locations ─< location_facilities, location_aliases, location_external_ids
locations ─< posts ─< photos            (photo id = the media_uploads id it came from)
             posts ─ reviews ─< review_ratings
             posts ─ spending_reports
locations ─< visits, saved_places, collection_items >─ collections
profiles ─< follows >─ profiles
reports, suggested_edits, location_submissions, appeals → moderation_actions (append-only)
location_merges (source → target, with a summary of what moved)
```

A **post** is one visitor experience: `kind = 'photos'` (photos plus an optional caption and
spend) or `kind = 'review'` (rating, text, optional sub-ratings, recommend/return, spend,
photos). The place's founding contribution is a photo post with `is_founding = true`.

Names are stored as entered and in a normalised form (`bt_normalize_name`: lowercase,
accents removed, `&` → `and`, Akan letters mapped, punctuation collapsed). Search uses a
`search_vector` (name, aliases, area, category, description) plus trigram similarity.

## Derived statistics

`bt_refresh_location_stats(location_id)` runs from triggers on posts, reviews, photos,
spending, saves and visits and maintains, on `locations`:

- `rating_avg`, `rating_count` — the mean of **each reviewer's most recent active review**
  (latest visit date, then latest created). Repeat visits update a person's say; they never
  add weight. Ranking uses a Bayesian average (prior mean 3.6, weight 5) so one 5★ review
  doesn't outrank fifty 4.6★ reviews.
- `review_count`, `photo_count`, `save_count`, `last_activity_at`.
- `cover_photo_id` — the active photo with the best score: helpful votes, +3 if taken in
  the last 180 days, +1 for exterior, interior, view or food photos.

Spending (`spendingStats`, budget discovery): reports in the last 24 months; median, 25th and
75th percentile **per person**; shown only with at least 2 reports, otherwise an explicit
"not enough reports" state.

Trending (`bt_trending`): 14-day activity — posts × 3, photos × 1, helpful votes × 1,
saves × 2 — minimum score 4. Documented on the home page.

## Integrity rules enforced in the database

- **No duplicate places at one spot**: exclusion constraint `locations_no_same_name_nearby`
  (same normalised name and overlapping ~45 m box, active places only), plus unique
  external ids. Application-level matching is in [04](04-duplicate-prevention.md).
- Visit dates can't be in the future; spending currency and per-person amount are derived
  from the place; photos must belong to the same place and owner as their post.
- One helpful vote per person per target; never on your own content.
- One open report per reporter per target; anonymous reports need a contact email.
- Members can't write ratings, counts, statuses or roles: those columns aren't granted.
- `moderation_actions` is append-only (no update/delete grants or policies).

## Access model (RLS)

Deny by default: privileges are revoked from `anon` and `authenticated`, then granted per
table and per column. Every table has RLS enabled.

| Data | Anonymous | Member | Owner | Moderator |
|---|---|---|---|---|
| Active places, posts, photos, reviews, spending | read | read | read own hidden/removed | read all |
| Places: insert | — | contributors (not suspended) | — | update via audited functions |
| Posts/reviews/photos | — | insert as self | update/delete own | hide/remove/restore via function |
| Profiles | public columns | public columns | update own (not role) | — |
| Visits, saved places | only if the owner made them public | same | full | — |
| Collections | public ones | public ones | full on own | hide |
| Reports | insert via server only | insert as self | read own | read/resolve |
| Moderation log | — | — | entries about you | read |

The server connects as a privileged user but runs each request inside a transaction that
switches to `anon` or `authenticated` and sets `request.jwt.claims`, so `auth.uid()` and
these policies apply to application queries exactly as they would through PostgREST.
`asService` (policy bypass) is used only for rate-limit counters, anonymous reports,
account deletion and slug lookups — each reviewed individually.

## Moderator operations

All in `…0500_governance_functions.sql`, `SECURITY DEFINER`, each first calls
`bt_require_moderator()` and writes `moderation_actions` via `bt_log_action`:
`bt_moderate_content`, `bt_resolve_report`, `bt_review_suggested_edit`,
`bt_moderator_edit_location`, `bt_set_suspension`, `bt_set_role` (admins only),
`bt_resolve_appeal` (overturning restores content or lifts the suspension),
`bt_close_submission`, `bt_merge_locations`, `bt_duplicate_pairs`.

**Merging** (`bt_merge_locations`) moves posts, photos, reviews, spending, visits, saves,
collection items, aliases (the duplicate's name becomes an alias), external ids and open
reports to the kept place; the earliest founder is credited; the duplicate becomes
`status = 'merged'` with `merged_into` set, so its URL permanently redirects.
