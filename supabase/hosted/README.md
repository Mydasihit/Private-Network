# Private test copy

**Retired on 2026-12-27. This database is now production, so none of the steps below may be run on it.** See `production.md`.

Approved by Mark on 2026-12-25: a private copy with test money, at no cost. Ask first, with the price, about anything that would charge.

- Supabase project: `pmbazumraznjkjjhfwyf` (address `https://pmbazumraznjkjjhfwyf.supabase.co`), in a different account from the Supabase connector. The connector cannot see it; the connector's own project is another live app and must not be touched.
- Access is through the Management API at `api.supabase.com`. The token is a network secret on the "Private Network" cloud environment, so requests need no key in the code. The token should cover this project only.
- Vercel: project `private-network-test` on the free plan, functions in Dublin beside the database. Preview address: `https://private-network-test-git-cl-7816b8-mydasihit-gmailcoms-projects.vercel.app` (branch `claude/project-thread-6j1bf7`). Both variables are set for previews only, so a production build has no database to talk to.

## Steps

1. Confirm the project is healthy and empty: no tables in `public`, no rows in `auth.users`.
2. Turn off public sign-up in the auth settings (`disable_signup`), keep anonymous sign-in off, and set the minimum password length to match `supabase/config.jsonc`.
3. Apply `supabase/migrations/` in order, recording each in `supabase_migrations.schema_migrations`. Check that the two `pg_cron` jobs, the storage buckets and their policies exist, and compare the functions `anon` and `authenticated` can run with `tests/db/access.test.ts`. Read the security advisors.
4. Run `test-copy.sql` once. The database then refuses any email that is not in `private.invited_emails`, and test money is on. Do not run `supabase/seed.sql`.
5. Add the test emails to `private.invited_emails`, then create confirmed accounts for an administrator, operations, finance, a business and publishers. Never commit passwords.
6. Create the Vercel project from the repository. `main` holds only the status file, so deploy `claude/v1-new-look`. The only variables are the two in `.env.example`. Never add a secret or service-role key.
7. Keep Vercel's sign-in protection on. On the free plan it covers preview addresses but may leave the production address open, so use a preview deployment. Protection also hides `/l/<code>` tracking links from visitors and WhatsApp previews.
8. Try the main journey on the hosted copy, then record the results in `BUILD_STATUS.md`.

From here on, database changes are new migrations; do not edit the existing files.

Done on 2026-12-25: steps 1 to 8. What differed from the plan:

- Accounts were made with SQL in `auth.users` and `auth.identities`, because sign-up is off. Each email has to be in `private.invited_emails` first.
- Vercel makes the first deployment of a project a production one, on an open address. It was cancelled before it built. Later ones are previews. Do not deploy to production.
- Vercel's sign-in page also stands in front of `/l/<code>`. Someone who is not let in sees that page, and the click is not counted.
- Sample people and businesses use `@example.com` addresses, so no email can reach them. Password reset does not work for them.
- Every push to the repository builds a new preview. A push to `main` would try to build production.

Accounts, all `@example.com` with one shared password that is not in the repository. To change it, update `encrypted_password` in `auth.users` with `extensions.crypt`.

| Account | Who |
| --- | --- |
| `publisher` | Amara Okafor, verified, one paid post, 1,500 naira of test money |
| `publisher2` | Chidi Nwosu, nothing set up, for trying the first steps |
| `business`, `style` | Two verified businesses, each with a running campaign |
| `operations`, `finance`, `admin` | Staff |
| `checker` | Used for the hosted checks |

## Open sign-up, 2026-12-25

Mark asked to sign up and test. Migration 21 was applied and the data kept. `open-test-signup.sql` then replaced the invitation check with a limit of 200 accounts, so any email works. The same file lets proof be sent straight away and withdrawals start at 100 naira, for testing only. From 2026-12-26 the Gmail sender works, so `mailer_autoconfirm` is off and sign-up asks for the emailed code, as in production. The receiving account is the made-up Test Bank 0000000000. Bank accounts saved before migration 21 have to be added again.
