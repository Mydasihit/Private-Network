# Production

Status on 2026-12-25: prepared, not online. Waiting for Mark's answer on hosting cost.

## Plan

- Database: reuse project `pmbazumraznjkjjhfwyf`, after clearing the test copy from it. Clearing cannot be undone, so it needs Mark's go-ahead.
- App: a Vercel project that builds production from `main`. Merging the release pull request is the launch.
- Address: the free `vercel.app` one for now. Links use Vercel's production address, so a new domain is picked up on the next deployment. **Keep the old address attached when a domain is added**, or tracking links already shared stop working.

## Steps

1. Clear the test copy: accounts, files, tables, `private` schema and scheduled jobs. Confirm it is empty.
2. Apply `supabase/migrations/` in order and record each one. Do not run `seed.sql` or `test-copy.sql`.
3. Run `production.sql`.
4. Send `production-auth.json` to the auth settings, with `site_url` set to the production address and the two email templates from `supabase/templates`. The hosted default code length is 8 and the app expects 6.
5. Set up email. Supabase's own sender only reaches the project's team, so it needs an SMTP account. Without a domain, that is a Gmail account with an app password, typed by Mark into Supabase and never sent in chat: host `smtp.gmail.com`, port 465.
6. Set the two public variables in Vercel for production. There are no secrets.
7. Mark signs up in the app. Then run `select private.make_first_administrator('<their email>');`.
8. Mark enters the receiving bank account under Admin, Settings.
9. Compare the callable functions with `tests/db/access.test.ts`, read the security advisors, and try a sign-up, a password reset and a small real top-up and payout.

## Rate limits

The app's server calls Supabase for everyone, so Supabase sees few addresses and its per-address limits are shared. The values in `production-auth.json` allow for that. Emails stay at 60 an hour because Gmail limits a personal account each day.
