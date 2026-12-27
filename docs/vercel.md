# Whenly on Vercel Services

Use the Git repository root with the Services preset. The project routes /api/* to FastAPI and other requests to Next.js. Both use the same public domain. Keep the managed database outside the deployment.

## Production

Set these variables in the production environment only. Keep real values out of version control, build logs, screenshots and NEXT_PUBLIC_* variables.

- DATABASE_URL uses postgresql+psycopg:// with the Supabase transaction pooler on port 6543 and a percent-encoded password. Keep migrations on a separate direct or session connection. The runtime verifies the Supabase server against the [public CA](https://supabase-downloads.s3-ap-southeast-1.amazonaws.com/prod/ssl/prod-ca-2021.crt) in backend/supabase-ca.crt.
- SEED must match the seed used to generate the scheduled games. Preserve it between builds.
- PRODUCTION=1
- CONTACT_EMAIL is optional and will be public. Leave Google credentials unset until the OAuth redirect URL is configured.

Leave automatic system environment variables enabled. The canonical domain defaults to VERCEL_PROJECT_PRODUCTION_URL. Open the primary production domain for gameplay. After adding whenly.fun, set APP_URL and SITE_URL to https://www.whenly.fun and redeploy, then redirect secondary domains to it. Keep API_ORIGIN unset. Do not give preview deployments access to production data. Use an isolated database for previews.

## Checks

Open /api/v1/health and check for {"ok":true}. Try practice, reload, submit a guess, and verify the year fact after solving a daily round. Check the daily puzzle on the primary domain. The first daily request with less than a week scheduled refills the queue under a database lock. No persistent worker or cron job is required. Continue to review new yearly content before importing it. In-memory request limits apply per instance.

## Security checks before promotion

- Enable MFA for every owner of GitHub, Vercel, Supabase, Hostinger and Google. Keep recovery codes offline. Remove unused collaborators and tokens.
- Keep production variables scoped to production. Use a separate database for preview builds. Rotate any exposed credential through the provider. Coordinate changes to SEED with the puzzle schedule and active sessions.
- Keep the database on a least-privilege runtime role. FastAPI uses SQLAlchemy directly. Verify other integrations before disabling an unused Supabase Data API. If it stays enabled, review table grants and row level security for every exposed schema. See [Supabase access controls](https://supabase.com/docs/guides/database/secure-data).
- Review [Vercel firewall limits](https://vercel.com/docs/vercel-firewall/vercel-waf/rate-limiting) and costs before changing account settings. Start with observation for /api/v1/contact, /api/v1/metrics and /api/v1/practice. Group by route and client IP. Allow for shared networks. The app's 180 requests per minute limit is per process. Monitor HTTP 429 rates before and after each change.
- Keep an encrypted off-site backup of user data and a separate copy of the schedule seed. Test restoring to a disposable database before relying on a backup. Record the last successful restore date and retention window. See [Supabase backups](https://supabase.com/docs/guides/platform/backups).
- On a staging build, run the backend tests against a disposable PostgreSQL database and the frontend production build. Confirm sign-in, sign-out, guest resume, clues, sharing, and the traffic frame. The main page blocks third-party framing and scripts from other origins. Inline scripts remain enabled for Next.js hydration. Keep untrusted content out of raw HTML.
- After a release, check /api/v1/health, the home page and practice. Monitor errors and authentication failures. Roll back the deployment if a regression affects gameplay. Avoid logging request bodies, cookies, OAuth parameters or private challenge links.
