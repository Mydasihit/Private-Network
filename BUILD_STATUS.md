# Private Network: build status

Last updated: 2026-12-25
Stage: planning. The repository exists but is empty. No application code or cloud project exists yet.
Plan: https://claude.ai/artifact/F3M9XVYBxa8zpRaeGx3Zuc

This file will be committed to the root of https://github.com/Mydasihit/Private-Network when the build starts.

## Completed

- Read the BRD, PRD, Domain Model, ERD and both database schema options.
- Compared the documents and proposed a resolution for each conflict.
- Loaded both schemas into a throwaway PostgreSQL database and tested them.

## In progress

- Waiting for Mark to confirm the recommended decisions.

## Outstanding, in build order

- [ ] Setup: project skeleton, automated checks, local database, combined schema as migrations, WhatsApp Status sharing test on real Android phones
- [ ] Phase 1: accounts, roles, publisher and audience profiles, advertiser organisations, consent, verification
- [ ] Phase 2: ledger, balances, advertiser funding (payment sandbox)
- [ ] Phase 3: campaigns, creatives, rewards, reserve, review, cancellation
- [ ] Phase 4: matching, feed, saved, placements, tracking links
- [ ] Phase 5: sharing, evidence, review, reward crediting, expiry
- [ ] Phase 6: payout accounts, withdrawals, disputes, reversals, reconciliation
- [ ] Phase 7: reporting, notifications, fraud flags, launch checks

## Known issues in the source documents

- Option 1's ledger cannot record platform or clearing accounts, so funding and fees cannot balance.
- Option 1's `wallet_balances` view counts unposted transactions.
- Option 2 accepts a placement that uses another campaign's creative or channel.
- Option 2 deletes evidence, reviews and status history when a placement is deleted.
- Neither schema refuses to post an unbalanced ledger transaction. The posting function must enforce it.
- The profile update policy in both lets a suspended user set their own account back to active.
- Neither schema has: creative asset owner, campaign destination link, placement limits, evidence deadlines, platform fee, campaign reserve account, payout accounts, consent records, campaign manager role, evidence fingerprint.
- Option 1 ends mid-table in section 15, in Drive and in the project copy.

## Technical decisions (proposed, not yet confirmed)

| ID | Decision | Reason |
| --- | --- | --- |
| T1 | Schema option 2 is the base, with option 1's composite placement constraints and audience fields added | Only option 2 can hold a balanced ledger |
| T2 | Build the ledger before placements | Accepting a placement must check and hold budget |
| T3 | One active tracking link and at most one reward obligation per placement | Prevents duplicate credits |
| T4 | Reward obligation is the authority for reward state; placement status is updated with it in one function | The Domain Model requires the two to stay separate |
| T5 | Add `expired` to placement status, `scheduled` to campaign status, `pending` to publisher status | Required by the BRD and PRD, missing from option 2 |
| T6 | Payment provider sits behind an interface, sandbox first | No provider account exists yet |
| T7 | Next.js web app with publisher, advertiser and admin areas on one Supabase backend | The PRD calls for a mobile-first web app and shared services |

## Unresolved product questions

Recommendations and reasons are in the plan.

| # | Question | Recommended | Needed by |
| --- | --- | --- | --- |
| 1 | Platform fee | Percentage on top of reward, starting at 30% (a guess) | Phase 2 |
| 2 | What the budget covers | Reward plus fee, held on acceptance | Phase 2 |
| 3 | Reward types | Fixed per approved placement only | Phase 3 |
| 4 | When rewards can be withdrawn | On approval | Phase 5 |
| 5 | Withdrawals | Paystack, 1,000 naira minimum, finance approval, platform pays the fee | Phase 6 |
| 6 | Cancellation and refunds | Honour accepted placements, return the rest to the advertiser wallet | Phase 3 |
| 7 | Publisher participation | Browse after onboarding, verified before first acceptance | Phase 1 |
| 8 | Minimum age | 18, date of birth required, payout name must match | Phase 1 |
| 9 | WhatsApp Status proof | Screenshot at 12 hours or later, within 48 hours of accepting, one resubmission | Phase 5 |
| 10 | Campaign visibility | Automatic rules plus admin changes | Phase 4 |
| 11 | Repeat participation | One placement per publisher per campaign | Phase 4 |
| 12 | Publisher details shown to advertisers | Code and city only | Phase 7 |
| 13 | Evidence retention | 90 days after the campaign closes | Phase 7 |

Legal questions, needed before the first paid campaign:

- Do paid Status posts from personal accounts breach WhatsApp's ban on non-personal use?
- Does each campaign need ARCON approval, and who applies?
- Does holding advertiser and publisher balances need a CBN licence?

## Tests performed

| Test (2026-12-25, throwaway database) | Option 1 | Option 2 |
| --- | --- | --- |
| Table definitions load | Pass | Pass |
| Platform or clearing account can be recorded | Fail | Pass |
| Balance excludes unposted transactions | Fail | No view provided |
| Overcommitted budget refused | Fail | Pass |
| Another campaign's creative or channel refused | Pass | Fail |
| Profile created at sign-up | Fail | Pass |
| Unbalanced transaction refused | Fail | Fail |
| Suspended user cannot reactivate self | Fail | Fail |

No application tests exist yet.

## Dependencies and integrations

| Dependency | Status |
| --- | --- |
| GitHub repository | Mydasihit/Private-Network, checked 2026-12-25: empty, no commits |
| Supabase project | Not created; needs Mark's go-ahead |
| Vercel project | Not created; needs Mark's go-ahead |
| Paystack | No account confirmed; payouts need a registered business |
| SMS or email for sign-in codes | Provider not chosen |
| Short domain for tracking links | Not chosen |
| Creator Network, DOS engines | External references and outgoing events only in V1 |
