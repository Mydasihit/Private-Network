# 0011: Free hosting on Netlify, with our own backup

Date: 2026-12-26. Decided by Mark: launch at no monthly cost.

## Decision

- The app runs on Netlify's free plan. Netlify allows commercial use on it. Vercel's free plan does not.
- The database stays on Supabase's free plan, which gives no backups to count on and can pause a quiet project.
- A scheduled Netlify function copies the records every day at 01:17 UTC to Netlify's private storage (Blobs, store `backups`) and keeps 35 days. The daily call also keeps the database in use.

## How the backup is protected

- `export_records` runs in one statement, so the copied ledger adds up. It asks for a long random key. The database keeps only the key's fingerprint, and the key is a secret in Netlify. The app still has no service-role key.
- The copy holds names, emails, bank account numbers and money records, so it never goes into the repository, a log or a chat.
- It leaves out visits, messages and passwords. Uploaded pictures are not copied either.
- Admin, Money shows the last backup and warns after 36 hours without one.

## What we accept

- Up to a day of records can be lost.
- The app's functions run in Ohio on the free plan, and the database is in Ireland, so pages are slower than they could be.
- The app pauses until the next month if the free credits run out. Netlify warns by email from half way.
- Restoring is by hand: apply the migrations to an empty project, create the accounts with the same ids, load the tables, and ask people to reset their passwords. This has not been rehearsed.

Move to paid plans when real balances build up, the database first.
