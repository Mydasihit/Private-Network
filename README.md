# Private Network

A marketplace where businesses fund campaigns and people share them with their own contacts for a reward. Part of Distribution OS.

See [BUILD_STATUS.md](BUILD_STATUS.md) for what works today, and [docs/decisions](docs/decisions) for why it is built this way.

## Run it

You need Node 22 or later and Docker.

```sh
npm install
npx supabase start            # local database, sign-in and a test inbox
cp .env.example .env.local    # then paste the publishable key that Supabase printed
npm run dev
```

Open http://localhost:3000. Emails, such as sign-up codes, arrive in the test inbox at http://127.0.0.1:54324.

### First administrator

Sign up in the app, then run this once against the database. After that, use the Team page.

```sql
select private.make_first_administrator('you@example.com');
```

## Check it

| Command | What it does |
| --- | --- |
| `npm run typecheck` and `npm run lint` | Types and code style |
| `npm test` | Access rules and account rules, against the local database |
| `npm run test:e2e` | Sign-up, profiles and reviews in a phone-sized browser. Run `npm run build` first |
| `npm run db:reset` | Rebuilds the local database from the migrations |
| `npm run db:types` | Regenerates `src/lib/database.types.ts` after a migration |

Tests refuse to run against anything but a local Supabase.

## Layout

| Path | Contents |
| --- | --- |
| `supabase/migrations` | Tables by domain context, then access rules, then account functions |
| `src/features` | Server actions by area: auth, publisher, advertiser, admin |
| `src/app` | Pages |
| `src/components` | Shared interface parts |
| `tests/db`, `tests/e2e` | Database and browser tests |

## Rules for changes

- Browsers never write to tables. Add a database function that checks the caller, and grant it by name.
- New tables need row level security. `tests/db/access.test.ts` fails without it.
- The app has no service-role key. Keep it that way.
- Never edit a migration that has reached a shared database. Add a new one.
