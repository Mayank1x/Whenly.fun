# Whenly owner dashboard

Open /insights and sign in through Whenly with the linked Google account. No visitor analytics are emitted by this page. The public markup is an empty sign-in shell marked noindex. GET /api/v1/insights checks the current session, expiration, verified status and account binding before reading aggregates. Responses use private, no-store.

The initial server binding in backend/insights.py is a fingerprint of the confirmed account. To revoke access set WHENLY_OWNER_SHA256 to disabled in the backend environment and redeploy. To replace it, verify the new owner's account independently. Use the lowercase SHA-256 hex digest of the UTF-8 string `whenly-owner:<users.id>:<users.sub>` as the override. Never use a display name for authorization or publish the raw IDs.

## Reading the report

- All days use UTC. The chart includes the current partial day. Missing days display zero, including dates before collection began.
- Active players are distinct profiles that guessed or used a clue, grouped by attempt date. Returning players were also active the preceding UTC day. Clearing a three-round daily counts as a solve. Simply opening the puzzle is excluded.
- Views include refreshes. Focus seconds are assigned to the minute received. Divide the previous five complete minutes of focused seconds by 300 for estimated concurrent tabs. Multiple tabs, network loss, opt-outs and blocked requests can affect these numbers. Profiles and tabs are not unique people.
- Traffic refreshes every minute when visible. Player totals are cached per backend instance for up to three minutes. A five-second SQL statement timeout limits report work. No new per-visitor requests or tables are required.

## Checks

Run pytest on backend/test_whenly.py with a local database. Run backend/benchmark_insights.py with local PostgreSQL for a one-million-row temporary report benchmark. This measures a single query, not concurrent users. After a production frontend build, run frontend/scripts/check-insights.cjs from frontend with NODE_ENV=production. It mocks API responses.

Before the monthly player query approaches the timeout, precompute daily aggregates and refresh just the current day. Monitor Vercel requests, function usage, Supabase storage, egress and database latency separately.
