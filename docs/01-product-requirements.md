# BeenThere — Product Requirements (v1)

> Real places. Real people. Real experiences.

## Problem

People in Accra and Kumasi decide where to eat, drink, stay and spend a weekend from
scattered sources: promotional Instagram pages, out-of-date directory listings and
word of mouth. Business-controlled pages show staged photos and hide bad experiences.
There is no trusted, visual place to see what a place actually looks like *now* and
what people actually spent there.

## Product

A mobile-first web app where the community creates and maintains **one canonical
profile per physical place**, and fills it with original photographs, reviews and
self-reported spending. Anyone can browse; an account is needed only to contribute
or use personal features.

## Users

| User | Needs |
|---|---|
| Browser (no account) | Discover places visually, check what a place looks like, what people paid, read honest reviews, share links. |
| Contributor | Add places that are missing, post photos and experiences, get credit ("First discovered by"), keep a personal journal of places. |
| Planner | Find something within a budget for N people in a city; save and organise places into collections, share them. |
| Moderator | Keep content honest: handle reports, duplicates, merges, edit suggestions, abusive accounts, privacy/copyright complaints, appeals. |

Businesses have **no special role**. They can contribute and report like anyone,
but cannot control a profile or remove legitimate reviews.

## Principles (binding)

1. One canonical profile per physical place; branches are separate places.
2. Locations are created by the community; the founding contributor gets credit, not ownership.
3. Every photo and review belongs to an existing location.
4. Authentic visitor content first; no fabricated metrics, prices or "verified" labels.
5. Browse without an account; authenticate only to contribute or personalise.
6. No paid APIs or AI services in the core; no blockchain.

## Scope of v1

**In:** community location creation with duplicate prevention; location profiles;
photo posts; reviews with multi-visit-safe ratings; spending reports and budget
discovery; search (full-text + fuzzy + geographic) and map discovery; discovery
feed; saved places, collections, follows, helpful votes, sharing; public profiles;
reporting, suggested edits, appeals; moderation dashboard with merge tool and
audit log; account export and deletion; SEO (SSR, sitemaps, OG previews,
structured data); legal and guideline pages.

**Out (explicitly):** direct messaging, stories, video, business accounts/claims,
paid placement, AI-generated content, native apps, push notifications,
verified-visit mechanisms (we never label visits "verified" in v1).

## Key requirements and acceptance criteria

| Area | Acceptance |
|---|---|
| Location creation | Required: name, category, country, city, area, map coordinates, ≥1 original photo. Optional: address, description, website, contact, hours, price range, facilities. Creator recorded as founding contributor with no extra privileges. |
| Duplicates | Server-side candidate search before every create; confirmed duplicates are blocked and redirected; likely matches must be explicitly dismissed; concurrent identical submissions produce exactly one location; DB constraint is the last line of defence; branches are allowed. |
| Location page | Permanent slug URL; gallery with category filters and full-screen viewer; rating, counts, map, founder credit, recent experiences, spending summary, facilities; actions: add photos, review, save, directions, suggest edit, report, share. |
| Photos | Multi-file, drag-and-drop and camera; previews, progress, client compression; server validates real file contents, strips all metadata (incl. GPS), produces responsive WebP sizes; rights confirmation required. |
| Reviews | 1–5 overall, text, visit date, optional photos, spend + party size, recommend, visit again, category-specific sub-ratings; edit/delete own; multiple visits allowed; documented aggregation (latest review per person). |
| Budget | Budget + people + city + category → places whose *reported* per-person median fits; show typical spend, range, contributor count, recency; say clearly when data is insufficient. |
| Search | Names, categories, cities, areas, descriptions; typo tolerant; filters for city, area, category, rating, budget, distance, recently added, most reviewed, recently visited. |
| Privacy/security | RLS on every table; server-side auth and ownership checks; rate limits; no private data on public profiles; export + delete account. |

## Success metrics (to instrument after launch, not faked)

Weekly contributors; places created per week and % later merged as duplicates
(target < 3%); photos per place; share-link opens; % of places with ≥ 2 spending
reports in Accra/Kumasi.
