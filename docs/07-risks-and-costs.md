# Technical Risks and Operating Costs

## Risks

| Risk | Impact | Mitigation |
|---|---|---|
| Duplicate places created with creative naming | Fragmented reviews | Layered prevention (see 04), override audit trail, moderator duplicate finder, lossless merges. |
| Wrongful "same place" blocks (e.g. two shops with the same generic name next door) | Frustrated contributors | Blocking also requires same category; users can send the submission to moderators with their photos. |
| Fake reviews / business manipulation | Trust | Rate limits, minimum review length, one rating per person per place in the average, no auto-hide on reports (prevents businesses hiding bad reviews), moderator audit trail, appeals. |
| Stolen or private photos | Legal/privacy | Rights confirmation, metadata stripping, report reasons for stolen/privacy/copyright, moderators can remove content and storage files. |
| Storage/bandwidth growth | Cost | Three WebP renditions capped at 1600 px, ~150–350 KB total per photo; feeds use 480/960 px; immutable caching; per-user daily upload cap. |
| Serverless connection exhaustion | Outages | Supabase pooler (transaction mode), small per-instance pool (`max: 5`), `prepare: false`. |
| Tile provider limits | Broken maps | Tile URL is configurable; map loads only on demand (location pages use a static-feeling lazy map). |
| Session revocation lag (local JWT verification) | Signed-out token usable ≤ 1 h | Short JWT expiry (Supabase default 1 h); suspension is enforced in the database on every write. |
| Sparse spending data early on | Budget feature feels empty | Honest "not enough reports yet" states; prompt for spend on every review. |

## Estimated monthly infrastructure cost (USD)

| Stage | Supabase | Vercel | Tiles | Email | Total |
|---|---|---|---|---|---|
| Private beta (< 1k users, < 20k photos) | Free tier (500 MB DB, 1 GB storage, 5 GB egress) → likely Pro **$25** once storage passes 1 GB | Hobby $0 (non-commercial) or Pro **$20** | CARTO free tier / self-host later **$0** | Supabase built-in SMTP is rate-limited; Resend/Postmark free tier **$0** | **$0–45** |
| Launch in Accra + Kumasi (~10k MAU, ~100k photos ≈ 30 GB) | Pro $25 + storage ~$0.6 + egress (~250 GB → ~$20) | Pro $20 | ~$0–50 | ~$15 | **≈ $80–130** |
| Growth (~100k MAU, 1M photos ≈ 300 GB) | Pro + compute add-on ~$60 + storage ~$6 + egress (~2 TB) ~$180 | Pro $20 + usage ~$40 | Paid tiles or self-hosted ~$100 | ~$35 | **≈ $450–550** |

The biggest lever is image egress; moving media behind a CDN with cheaper egress
(e.g. Cloudflare R2 + CDN, zero egress fees) is a contained change because storage
access goes through the `ImageStore` interface.
