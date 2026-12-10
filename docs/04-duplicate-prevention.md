# Duplicate Location Prevention

Goal: exactly one canonical profile per physical place, while different branches of
the same business keep separate profiles.

## Layers

| # | Layer | Where | Purpose |
|---|---|---|---|
| 1 | Live candidate check | `checkDuplicatesAction` as the user picks the map point and types the name | Guide the user to an existing profile before they upload anything. |
| 2 | Authoritative check | `createLocation` service, inside a transaction holding `pg_advisory_xact_lock(hash('location-create', city_id))` | Re-runs candidate search and scoring after acquiring the lock, so two concurrent submissions for the same city are serialised and the second sees the first. |
| 3 | Database constraint | `locations_no_same_name_nearby` exclusion constraint (`btree_gist`) on `(name_normalized WITH =, dedupe_box WITH &&) WHERE status = 'active'` | Even if application code is bypassed or buggy, two active places with the same normalised name cannot exist within ~45 m of each other. Violations (`23P01`) are reported as duplicates. |
| 4 | External identifiers | `location_external_ids (provider, external_id)` unique | When an identifier from a legitimate source is present, an exact match is a confirmed duplicate. |
| 5 | Moderation | Duplicate-pair finder, `duplicate` reports, merge tool | Catches what automatic matching cannot; merges preserve everything. |

## Normalisation (`lib/domain/names.ts`, mirrored by `bt_normalize_name()` in SQL)

1. Unicode NFKD, remove diacritics; lower-case.
2. `&` → `and`; remove apostrophes (`McDonald's` → `mcdonalds`).
3. Any non-alphanumeric → space; collapse whitespace.

**Core name** = normalised name minus: legal/generic words (`ltd`, `limited`,
`branch`, `outlet`, `restaurant`, `cafe`, `the`, …) and *location tokens* taken
from that place's own city, area and address (so `KFC Osu` → `kfc` when the area is
Osu, and `KFC Oxford Street` → `kfc` when the address is Oxford Street). If
stripping would leave nothing, the full normalised name is used.

**Acronym** = first letters of a ≥ 2-word core (`kentucky fried chicken` → `kfc`).

## Candidate retrieval (SQL)

Active locations within 1.5 km of the submitted point: the 400 nearest, plus any
whose name or alias has trigram similarity ≥ 0.3 (handles dense areas). Aliases
(from merges and moderators) are included.

## Scoring (`lib/domain/duplicates.ts`)

`nameScore` = max of:
* trigram similarity of full normalised names (same algorithm as `pg_trgm`),
* trigram similarity of core names,
* 1.0 if core names are equal,
* 0.95 if one name's acronym equals the other's core,
* the same measures against every alias.

| Verdict | Rule | Effect |
|---|---|---|
| `same` | external id equal; **or** nameScore ≥ 0.9 and distance ≤ 120 m and same category; **or** same normalised name within 45 m (DB constraint) | Creation blocked. User is sent to the existing profile to add photos/review. They may ask a moderator to review the decision (the submission is queued with their uploads). |
| `likely` | nameScore ≥ 0.9 and distance ≤ 1.5 km; **or** nameScore ≥ 0.55 and distance ≤ 400 m; **or** same normalised address and nameScore ≥ 0.35 | Shown as "Is it one of these?". User must explicitly confirm "None of these — it's a different place" (the dismissed candidate ids are sent back and re-verified server-side; new candidates appearing meanwhile re-trigger the prompt). Overrides are recorded in `location_submissions` and surface in the moderation duplicate queue. |
| none | everything else | Nearby businesses with different names are **not** duplicates, even if metres apart. |

### Worked examples

| Existing | New submission | Result |
|---|---|---|
| `KFC Oxford Street` (Osu, 5.5560, -0.1830) | `KFC Osu`, 40 m away | core `kfc` = `kfc` → **same** |
| same | `Kentucky Fried Chicken Osu`, 60 m away | acronym `kfc` = core → **same** |
| same | `KFC Osu`, 1.2 km away (another branch) | **likely** → user confirms → separate branch profile |
| same | `KFC Spintex`, 9 km away | none → created |
| `Bloom Bar` | `Skybar 25` next door | none → created |

## Concurrency

`tests/db/locations.test.ts` fires 8 simultaneous identical submissions and asserts
exactly one location is created and the rest receive the `same` verdict pointing at
it. Without the advisory lock the exclusion constraint still guarantees a single
row.

## Merging

`merge_locations(source, target, reason)` (moderators only) moves posts, photos,
spending reports, visits, saves, collection items (deduplicated), aliases and
external ids; keeps the earlier founding contributor and records both in
`location_merges`; marks the source `merged` so its URL permanently redirects.
