# Security assessment

Scope: the application in this repository, its database migrations and its intended
deployment (Vercel + Supabase). Status as of 10 December 2026. This is a self-assessment by
the development team, not an independent penetration test — one is recommended before
public launch (see [10](10-launch-checklist.md)).

## Assets and threats

| Asset | Main threats |
|---|---|
| Accounts and sessions | Credential stuffing, session theft, privilege escalation to moderator |
| Community content | Spam, fake reviews, business manipulation, defacement, duplicate places |
| Photos | Malicious files, location leakage via EXIF/GPS, stolen or private images |
| Personal data (emails, private lists, visits) | Exposure through APIs or RLS gaps |
| Moderation | Abuse by or impersonation of moderators, unaudited changes |
| Infrastructure | Leaked service keys, open redirects, CSRF, XSS, DoS by heavy queries |

## Controls

**Authentication.** Supabase Auth (email + password, magic link, password reset). The server
never trusts the cookie's claims: the access token is verified locally with `jose`
(HS256 secret or the project's JWKS), audience `authenticated`, and only the verified `sub`
is used. Magic links don't create accounts (sign-up requires accepting terms). Sign-in,
sign-up and reset are rate limited per hashed IP; responses don't reveal whether an email
exists.

**Authorisation — two layers.** (1) Services check the viewer and suspension status
(`requireContributor`, `requireModerator`). (2) Every query runs as `anon` or
`authenticated` with RLS on every table and column-level grants, so a bug in layer 1 cannot
expose private rows or let members write derived fields (ratings, counts, roles, status).
Moderator actions go through `SECURITY DEFINER` functions that re-check the role and write
an append-only audit log. Role changes are admin-only. The moderation dashboard returns 404
to everyone else.

**Input validation.** Zod schemas shared by forms and the server; server-side parsing is the
authority. Database checks back up critical rules (dates, ranges, formats, ownership
consistency triggers).

**CSRF.** Server actions are POST-only with Next.js's built-in origin check; the upload
route checks `Origin`/`Sec-Fetch-Site` explicitly. Session cookies are `SameSite=Lax`.

**XSS.** React escaping everywhere; no `dangerouslySetInnerHTML` except JSON-LD (serialised
with `<` escaped). Leaflet popup HTML is built from escaped values. CSP with a per-request
nonce and `strict-dynamic`; `object-src 'none'`, `frame-ancestors 'none'`, `base-uri 'self'`.

**Redirects.** All post-auth `next` targets go through `safeRedirectPath` (relative,
same-origin paths only; rejects `//host`, backslashes, control characters). Auth emails
always link to the configured site URL, never a request header. Moderation redirects are
pinned to `/moderation*`.

**Uploads.** Size limit before reading; type detected from magic bytes (JPEG, PNG, WebP,
HEIC/HEIF — SVG, HTML, executables rejected regardless of extension); decoded with a pixel
limit; re-encoded to WebP at three sizes, which strips all metadata including GPS; stored
under random keys; the server is the only writer to the bucket. Uploads are tied to the
uploader and can be attached only by them, once. Abandoned uploads are deleted daily.
Users confirm photo rights; stolen-image, copyright and privacy reports are first-class.

**Abuse.** Postgres-backed fixed-window rate limits per user (or hashed IP) for place
creation, duplicate checks, posts, reviews, uploads, votes, reports, edits, follows,
collections, exports, appeals and read APIs. Reviews need 40+ characters; one review per
place per day per person; ratings count only each person's latest review; self-votes are
blocked. Reports never auto-hide content (so businesses can't mass-report bad reviews away).

**Secrets.** Only `NEXT_PUBLIC_*` reach the browser. The service-role key, JWT secret,
database URL, cron secret and rate-limit salt are server-only; `server-only` imports make
accidental client bundling a build error. `.env*` files are git-ignored.

**Privacy.** Emails are never in public tables or exports to others; visits and saves are
private by default; account deletion removes personal data and files; data export is
available to every user. Raw IP addresses are not stored (hashed with a secret salt).

**Transport and headers.** HSTS (2 years, preload), `X-Content-Type-Options: nosniff`,
`X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, restrictive
`Permissions-Policy`, `Cross-Origin-Opener-Policy: same-origin`.

## What is tested

| Area | Where | Result (last run) |
|---|---|---|
| Duplicate scoring incl. KFC / Kentucky Fried Chicken / branch examples | `tests/unit/duplicates.test.ts` | pass |
| Upload validation: magic bytes, SVG/HTML/EXE rejected, GPS stripped | `tests/unit/images.test.ts` | pass |
| Safe redirects, money, ratings, cursors | `tests/unit/domain.test.ts` | pass |
| 8 concurrent creations of one place → exactly 1 created | `tests/db/locations.test.ts` | pass |
| Exclusion constraint; foreign uploads rejected; suspended users blocked; members can't update places | `tests/db/locations.test.ts` | pass |
| Edit/delete only own reviews; future dates; anti-spam | `tests/db/contributions.test.ts` | pass |
| Private collections, saves, visits invisible to others; no email exposure; no self-granted roles | `tests/db/governance.test.ts` | pass |
| Moderator-only operations, audit trail, appeals by affected user only | `tests/db/governance.test.ts` | pass |
| Account export and deletion | `tests/db/governance.test.ts` | pass |
| Anonymous/member/moderator page access (404 for non-moderators) | `tests/e2e/contribute.spec.ts`, `public.spec.ts` | pass |
| Upload API rejects anonymous and cross-origin requests | `tests/e2e/public.spec.ts` | pass |
| Security headers and CSP present; open-redirect attempt neutralised | `tests/e2e/public.spec.ts` | pass |

Roles covered: anonymous visitor, member, contributor (member who has posted), suspended
member, moderator, admin.

## Residual risks and recommendations

1. **Token revocation lag** — locally verified JWTs remain valid until expiry (Supabase
   default 1 hour) after sign-out elsewhere. Suspensions still take effect immediately
   because writes check suspension in the database.
2. **Rate limits are per instance of Postgres, fixed-window** — adequate for launch; add an
   edge WAF/bot protection (Vercel Firewall or Cloudflare) before marketing pushes.
3. **No automated image moderation** (nudity/violence classifiers) — relies on reports.
4. **`style-src 'unsafe-inline'`** is allowed (Leaflet and React inline styles).
5. **Anonymous report email** is stored for follow-up; define a retention period.
6. **Dependency updates** — enable Dependabot/Renovate and `npm audit` in CI.
7. Commission an **external penetration test** and a legal review of the privacy notice
   and terms against Ghana's Data Protection Act, 2012 (Act 843) before launch.
