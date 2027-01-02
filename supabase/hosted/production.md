# Production

Status on 2026-12-27: steps 1 to 5 done and both public variables set for production in Netlify. Steps 1 to 3 must never be run again on this database. Steps 7 and 8 need Mark. Branch builds have no database variables on purpose, because the only hosted database is the live one.

## Plan

- Database: reuse project `pmbazumraznjkjjhfwyf`, after clearing the test copy from it. Clearing cannot be undone, so it needs Mark's go-ahead.
- App: a Netlify project that builds production from `main` with `netlify.toml`. Merging the release pull request is the launch. Netlify's free plan allows commercial use; Vercel's does not. Each production deploy uses 15 of the 300 monthly credits and the site pauses when they run out, so merge in batches. Previews are off.
- Address: the free `netlify.app` one for now. Links use the project's main address (`next.config.ts`), so a new domain is picked up on the next deployment. **Keep the old address attached when a domain is added**, or tracking links already shared stop working.

## Steps

1. Check again for real testers, then run `clear-test-copy.sql`. It erases accounts, files, tables, the `private` schema and scheduled jobs, and ends with a row of counts that must all be 0. Tried locally on 226 accounts: the migrations applied after it gave exactly the same database as a fresh one.
2. Apply `supabase/migrations/` in order and record each one. Do not run `seed.sql`, `test-copy.sql` or `open-test-signup.sql`.
3. Run `production.sql`.
4. Send `production-auth.json` to the auth settings, with `site_url` set to the production address and the two email templates from `supabase/templates`. The hosted default code length is 8 and the app expects 6.
5. Set up email. Supabase's own sender only reaches the project's team, so it needs an SMTP account. Without a domain, that is a Gmail account with an app password, typed by Mark into Supabase and never sent in chat: host `smtp.gmail.com`, port 465.
6. In Netlify, set the two public variables for production only, and `BACKUP_KEY` as a secret. Mark types it in, so nobody else sees it. Then open the window for an hour (see migration 23) and run the `backup` function once in Netlify, which registers the key's fingerprint. Remove both public variables from the old Vercel project, or its previews would use the live database.
7. Mark signs up in the app. Then run `select private.make_first_administrator('<their email>');`.
8. Mark enters the receiving bank account under Admin, Settings.
9. Compare the callable functions with `tests/db/access.test.ts`, read the security advisors, and try a sign-up, a password reset and a small real top-up and payout. Run the backup once from Netlify and check that Admin, Money shows it.

## Rate limits

The app's server calls Supabase for everyone, so Supabase sees few addresses and its per-address limits are shared. The values in `production-auth.json` allow for that. Emails stay at 60 an hour because Gmail limits a personal account each day.

## Emails (decision 18)

In this order. **The migration goes before the merge**: the app reads columns it adds, so the other way round breaks every signed-in page.

1. In Resend, add `privatenetwrk.site`, put its DNS records in GoDaddy and wait for "Verified". Make a key with sending access only, for that domain.
2. Apply migration 34 and record it.
3. In Netlify, add `RESEND_API_KEY` as a secret for production. Optional: `EMAIL_FROM` (default `Private Network <hello@privatenetwrk.site>`) and `EMAIL_REPLY_TO`.
4. Merge. If Admin, Settings still says "Not running yet" after ten minutes, the job key is not registered: see step 6 above.
5. Supabase, Authentication, SMTP: host `smtp.resend.com`, port 465, user `resend`, password is a Resend key. Paste the two files from `supabase/templates` into the email templates.
6. Press "Send me a test email" under Admin, Settings.
