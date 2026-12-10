# Deployment (Supabase + Vercel)

Nothing here has been run against a live Supabase project or Vercel account from this
repository's development environment (no credentials were available). The steps follow the
products' documented behaviour and the same code paths are exercised locally by the test
suites; verify each step on a staging project first.

## 1. Supabase project

1. Create a project in a region close to Ghana (e.g. `eu-west-2` London or `eu-central-1`).
2. **Database → Extensions**: nothing to do by hand — the first migration enables `postgis`,
   `pg_trgm`, `unaccent`, `btree_gist` and `citext` in the `extensions` schema.
3. **Project settings → API**: note the project URL, `anon` key, `service_role` key and the
   **JWT secret** (legacy HS256). If the project uses asymmetric signing keys only, leave
   `SUPABASE_JWT_SECRET` empty: tokens are then verified against the project's JWKS.
4. **Database → Connection string**: use the **transaction pooler** URI (port 6543) for
   `DATABASE_URL` in Vercel. Use the session/direct URI to run migrations.
5. Apply migrations from your machine:

   ```bash
   DATABASE_URL="postgres://postgres.<ref>:<password>@<host>:5432/postgres" npm run db:migrate
   ```

   Do **not** pass `--shim` (that creates local stand-ins for Supabase's own schemas).
6. **Authentication → URL configuration**: Site URL = your production URL; add
   `https://<domain>/auth/confirm` and `https://<domain>/auth/callback` to redirect URLs.
7. **Authentication → Email templates**: point links at the confirm route so the server can
   verify the token (works across devices):
   - Confirm signup: `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=signup&next={{ .RedirectTo }}`
   - Magic link: `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=magiclink`
   - Reset password: `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next=/auth/reset`
8. **Authentication → SMTP**: configure a real provider (Resend, Postmark, SES). The built-in
   sender is heavily rate limited.
9. **Authentication → Providers → Email**: keep "Confirm email" on; set minimum password
   length to 10 to match the app.
10. **Storage**: the `media` bucket is created by migration `…0800_storage` (public read,
    WebP only, 3 MB). Confirm it exists.
11. Create the first admin after signing up through the site:

    ```sql
    insert into public.user_roles (user_id, role)
    select id, 'admin' from public.profiles where username = '<your-username>';
    ```

## 2. Vercel project

1. Import the repository; framework preset Next.js; Node 20+.
2. Environment variables (Production and Preview — use a separate Supabase project for
   Preview):

   | Variable | Value |
   |---|---|
   | `DATABASE_URL` | Supabase transaction pooler URI |
   | `NEXT_PUBLIC_SITE_URL` | `https://<domain>` |
   | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | from Supabase |
   | `SUPABASE_SERVICE_ROLE_KEY` | from Supabase (server-only; used for storage writes and account deletion) |
   | `SUPABASE_JWT_SECRET` | legacy JWT secret, or empty to use JWKS |
   | `STORAGE_DRIVER` | `supabase` |
   | `NEXT_PUBLIC_MEDIA_BASE_URL` | `https://<ref>.supabase.co/storage/v1/object/public/media` |
   | `CRON_SECRET`, `RATE_LIMIT_SALT` | long random strings (`openssl rand -base64 32`) |
   | `NEXT_PUBLIC_MAP_TILE_URL`, `NEXT_PUBLIC_MAP_TILE_ATTRIBUTION` | tile provider (check its usage policy and terms) |

3. `vercel.json` schedules `/api/cron/cleanup` daily at 03:17 UTC; Vercel sends
   `Authorization: Bearer $CRON_SECRET`.
4. Deploy, then add the custom domain and update Supabase's Site URL.

## 3. After deploying

- Sign up, confirm the email, add a place with a photo, write a review, save it, open
  `/settings` and download your data.
- Check `/robots.txt`, `/sitemap.xml`, a place page's source for JSON-LD and Open Graph tags.
- Check response headers include the CSP and HSTS.
- Run Lighthouse on a place page on a throttled mobile profile.

## Rollback and backups

- Vercel: promote the previous deployment.
- Database: Supabase daily backups (Pro: 7 days; enable PITR for production). Migrations are
  forward-only; write a new migration to undo a change.
- Media: storage isn't versioned. Removed photos are deleted from storage on moderator
  removal and account deletion by design.
