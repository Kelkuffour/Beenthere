# Known limitations

Honest list of what is missing, simplified or unverified at this point.

## Not verified against live services
- **Supabase Auth, Storage and Vercel deployment were not exercised** from the development
  environment (no project credentials). Sign-up, email confirmation, magic links, password
  reset and Supabase Storage uploads follow the documented APIs but have not been run
  end-to-end. Locally, auth is covered by minting tokens with a test secret and verifying
  them through the same code path production uses; storage by the local driver.
- **Docker-based `supabase start` could not be used** in the build environment, so local
  development uses plain Postgres + PostGIS with a small shim of Supabase's `auth` schema
  and roles (`scripts/sql/local-supabase-shim.sql`). Behavioural differences from real
  Supabase are possible in edge cases (e.g. `auth.users` columns).

## Product
- One country (Ghana, GH₵) and two cities are seeded. Adding cities is reference data only;
  multi-currency budget comparison across countries is not implemented.
- No external place data import (Google/OSM). `location_external_ids` exists for it.
- Opening hours are a simple weekly schedule (one range per day; no holidays or split shifts).
- No notifications (email or push) for replies, follows or moderation outcomes — people see
  outcomes under Settings → Moderation notices.
- No automated image moderation or text toxicity screening; moderation relies on reports.
- Profile "achievements" are deliberately few and based on helpfulness, not volume.
- The map shows up to 300 pins per view, grouped by a simple screen-space grid (52px); there
  is no server-side clustering for very dense areas.
- Feed "Discover" is the newest posts with photographs, and "Trending" is helpful votes on
  posts from the last 14 days. Neither is personalised.
- Search ranking uses Postgres full-text + trigram; no synonyms list (e.g. "chop bar" ↔
  "local restaurant") yet.
- The UI is English-only; text is not yet extracted for translation.

## Technical
- Rate limiting is fixed-window in Postgres; fine for launch traffic, not a DDoS defence.
- Locally verified JWTs remain valid until expiry after a sign-out on another device.
- Route-level loading skeletons exist only for feed, search and budget: pages that can
  return a 404 (places, profiles, collections) render without a streamed skeleton so the
  HTTP status stays correct for search engines.
- Image renditions are WebP only (no AVIF), generated synchronously during upload; very
  large HEIC files on slow servers may take a few seconds.
- The cover-photo choice and trending scores are heuristics, documented in
  [03](03-database.md); they are not personalised.
- E2E tests run in Chromium only; Safari/Firefox were not tested automatically.
- The privacy notice and terms are product drafts and need legal review.

## Design and interface
- The filter sheet on Search is a native `<dialog>` opened by a button and needs JavaScript;
  without it, the sort links and the active-filter chips still work through plain URLs.
- Photo reordering in the uploader uses HTML5 drag and drop on desktop. On touch screens,
  where drag events do not fire, the "Move earlier" and "Move later" buttons do the same job.
- Live search suggestions need JavaScript; the search box still submits as a normal form.
- Several design references (Airbnb, Corner, Are.na, The Modern House, Mapstr, Duo Studio)
  could not be opened from the build environment. DESIGN.md records which were and were not
  reviewed; the direction for the unreachable ones comes from general knowledge of them.
- Map tiles come from CARTO's free basemap. In the sandbox used to build this, that host was
  blocked, so the map was verified with pins, clusters, sheet and list but grey tiles.
- Development photographs (`npm run seed:dev`) are Unsplash stock images stamped
  "DEV SAMPLE"; they do not show the fictional places they are attached to. See
  `scripts/dev-photos.md`.
