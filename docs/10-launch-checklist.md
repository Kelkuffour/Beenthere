# Launch checklist

## Infrastructure
- [ ] Production Supabase project (Pro plan, PITR on) separate from staging
- [ ] Migrations applied; `bt_schema_migrations` lists all nine
- [ ] `media` bucket exists, public read, WebP only
- [ ] Auth: site URL, redirect URLs, email templates (token_hash links), custom SMTP, confirm email on, password ≥ 10
- [ ] Vercel env vars set for Production and Preview (see [09](09-deployment.md)); `STORAGE_DRIVER=supabase`
- [ ] `CRON_SECRET` set and the cleanup cron visible in Vercel's Cron tab
- [ ] Custom domain with HTTPS; `NEXT_PUBLIC_SITE_URL` matches it
- [ ] Map tile provider chosen and its usage policy/attribution satisfied (or self-hosted tiles)
- [ ] Error monitoring (e.g. Sentry or Vercel Observability) and uptime checks
- [ ] Database usage alerts (storage, egress, connections)

## Security and privacy
- [ ] External penetration test, findings fixed
- [ ] Legal review of privacy notice and terms (Ghana Data Protection Act 2012, Act 843); register with the Data Protection Commission if required
- [ ] A real contact address for privacy, copyright and law-enforcement requests published
- [ ] Retention period for anonymous report emails decided and documented
- [ ] Dependabot/Renovate and `npm audit` in CI
- [ ] WAF / bot protection enabled on the domain
- [ ] Service-role key not present in any client bundle (search the built `.next/static`)

## Content and community
- [ ] **Dev seed never run against production** (`dev_seed_*` users and "(dev seed)" places absent)
- [ ] At least two trained moderators with clear guidelines and a response-time target
- [ ] Moderator rota for the first weeks; appeal reviews by a different moderator where possible
- [ ] Neighbourhood list for Accra and Kumasi reviewed by locals; missing areas added
- [ ] Category and facility lists reviewed (e.g. mobile money, generator backup)
- [ ] Founding contributors recruited to add real places with original photos before launch

## Quality
- [ ] `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:db`, `npm run test:e2e` green in CI
- [ ] Manual pass on a low-end Android phone on 3G: add a place, upload photos, review
- [ ] Lighthouse (mobile) on home and a place page: performance, accessibility, SEO
- [ ] Screen-reader pass (TalkBack, VoiceOver) on search, place page and contribution forms
- [ ] Search Console verified; sitemap submitted

## Day one
- [ ] Watch error rates, slow queries (Supabase Query Performance) and rate-limit hits
- [ ] Check the moderation queue and duplicate finder at least twice a day
