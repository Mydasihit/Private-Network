# Private Network: build status

Last updated: 2026-12-25
Stage: setup and phases 1 to 7 built and tested locally. A private test copy with test money is online; it is not ready for real money or outside users; see Before launch. Each phase has a branch that builds on the one before: `claude/v1-setup-accounts`, `claude/v1-ledger-funding`, `claude/v1-campaigns`, `claude/v1-placements` (phases 4 and 5 together), `claude/v1-withdrawals`, `claude/v1-reporting`, `claude/v1-new-look` (newest, holds everything). The test copy runs from `claude/project-thread-monrz3`.
Plan: https://claude.ai/artifact/F3M9XVYBxa8zpRaeGx3Zuc

## Completed

- Reviewed the documents, compared both schemas and agreed the plan.
- Setup: project skeleton, local Supabase, the combined schema as migrations, checks workflow.
- Phase 1, accounts:
  - Email sign-up with a 6-digit code, sign-in, password reset, sign-out.
  - Publisher details, versioned audience profile marked as declared, social accounts, progress ring.
  - Business profile and membership.
  - Consent recorded with the version shown.
  - Review queue, approve or reject with a reason, suspend and reactivate, staff roles.
  - Access rules on all tables, append-only audit log.
- Phase 2, ledger and funding:
  - Double-entry posting that refuses unbalanced, repeated or overdrawn movements, with permanent records.
  - Advertiser wallet, funding requests and history, with a payment sandbox labelled as test money.
  - Finance overview that checks the ledger adds up.
- Phase 3, campaigns:
  - Drafts in four parts: offer and dates, audience, content upload, reward and budget.
  - Budget set aside on sending, returned on rejection, cancellation or finish.
  - Review queue for staff, pause and restart, status history.
  - Campaigns start and finish by date on their own.
- Phase 4, matching and placements:
  - Campaigns shown to people whose contacts match, with the reason. Staff can add or remove people.
  - Feed that loads as you scroll, saved campaigns, a page for each post with its history.
  - One tap accepts, holds the money and creates the placement with its own link.
  - Clicks and different visitors counted apart, without link previews or crawlers.
- Phase 5, proof and rewards:
  - Steps to share from the phone's own menu, with copy and save as a fallback.
  - Screenshot upload after 12 hours, one more try, review page with a warning for reused files.
  - Approval pays the wallet at once and once only. Late places are freed on their own.
- Phase 6, withdrawals and disputes:
  - Bank account in the person's own name, withdrawals from 1,000 naira, finance approval, test payouts that succeed or fail.
  - A failed, rejected or cancelled withdrawal restores the exact balance.
  - Disputes from publishers and businesses, rewards taken back without going below zero.
  - Ledger checks against four working records, bank balance comparison, refunds recorded with a reference.

- Phase 7, results and oversight:
  - Campaign results by date, with cost per click and each post by code and city. Businesses can report a post.
  - Notifications with an unread count, staff overview with queue counts, search for people and businesses.
  - Review flags, settings for administrators, deletion of proof past its keeping time.
  - `#ad` in the shared words. Large campaign images are shrunk before upload.

- New look from Mark's mockup, on every screen. Discover has search, categories and a match label. Profile opens on activity with this week's earnings. Differences from the mockup are in decision 9.

- Private test copy on Supabase and Vercel, checked in a phone-sized desktop browser:
  - Sign-in, feed with pictures, accept, share, link, proof, approval, reward, withdrawal, test payout. The ledger added up afterwards.
  - Supabase refused an outside sign-up, and the database refused an uninvited account made directly.
  - Table and function access matches `tests/db/access.test.ts`. All 61 tables have row level security.
  - Not tested there: disputes, failed payouts, password reset and sign-up emails, real phones, WhatsApp.

## In progress

- Nothing.

## Before launch

Needs Mark:

- [ ] Share a test image and link to WhatsApp Status from two real Android phones. If WhatsApp drops the link or words, the core flow must change.
- [x] Go-ahead for a private test copy with test money (2026-12-25). Only no-cost plans; ask first about any charge.
- [x] A Supabase project in a different account, created by Mark: `pmbazumraznjkjjhfwyf`.
- [x] Put up the test copy (2026-12-25). Details: `supabase/hosted/README.md`.
- [ ] A Paystack account, which needs a registered business.
- [ ] Legal answers on WhatsApp's terms, ARCON and CBN, and real terms and privacy pages.
- [ ] Answers to the two money questions below.

Then to build or do:

- [ ] Live Paystack payments, payouts and webhooks, including money a bank returns after a payout was reported paid
- [ ] An email provider for sign-up codes, then hosting, backups, monitoring and a short link domain
- [ ] First run of the GitHub checks workflow
- [ ] Security review and load test on the hosted copy

## PRD release criteria (section 21)

Tested locally means it passes the automated tests with test money.

| Criteria | State |
| --- | --- |
| 1 to 13: profiles, campaigns, approval, discovery, saving, placements, links, proof, review, rewards | Tested locally |
| 14: advertisers can fund campaigns | Test money only |
| 15, 16, 18: budgets, earnings, campaign performance | Tested locally |
| 17: withdrawals | Test payouts only |
| 19: administrators manage essential operations | Tested locally. No page to assign campaign managers |
| 20, 21: access, audit records, no duplicate money | Tested locally |
| 22: reliable on supported mobile devices | **Not met.** Only tested in a phone-sized desktop browser |

## Known limits of what is built

- After sign-in the signed-out home page shows for about a second before the person's own page.
- Terms and privacy pages are drafts and say so. A lawyer must replace them before outside sign-ups.
- Phone numbers are not checked by SMS. No provider is chosen.
- Social accounts are what the person typed. Nothing connects to a platform.
- Businesses have one owner. Inviting colleagues is not built, though the tables allow it.
- Verification results show in the app only. No email is sent for them.
- No real money can move. The payment sandbox is the only provider, and it is off unless the local seed turns it on.
- The bank balance comparison is typed in by finance. Nothing reads a real statement.
- The bank account name is typed by the person in test mode, so the name check proves nothing until a live provider supplies it.
- If a bank returns money after a payout was reported paid, the system refuses to guess. That case needs building with the live provider.
- Sharing was tested with a stand-in for the phone's share menu. Whether WhatsApp keeps the image, words and link together on a Status is unknown.
- "I have posted it" is the person's word. The reviewer's check of the screenshot is the only proof.
- Status views and screenshots can be faked. The reused-file warning catches exact copies only.
- Anyone who knows a link can inflate its clicks. Clicks never pay.
- Sales and leads on a business's own page are not tracked (PRD items 145 and 148).
- Notifications appear in the app only, not by email or SMS.
- Businesses cannot add a logo and people cannot add a photo. Initials show instead.
- Moderators can read records but have no staff area.
- Campaign managers can see campaigns assigned to them, but there is no page to assign them or list them.
- A running campaign cannot be edited, and there is no way to request a change. It can be cancelled and made again.
- Old files are deleted when a member of staff presses the button, not on a timer.
- Nobody has checked uploaded files for harmful content beyond their declared type and the human review.

## Known issues in the source documents

- Option 1's ledger cannot record platform or clearing accounts, so funding and fees cannot balance.
- Option 1's `wallet_balances` view counts unposted transactions.
- Option 2 accepts a placement that uses another campaign's creative or channel.
- Option 2 deletes evidence, reviews and status history when a placement is deleted.
- Neither schema refuses to post an unbalanced ledger transaction. The posting function must enforce it.
- The profile update policy in both lets a suspended user set their own account back to active.
- Neither schema has: creative asset owner, campaign destination link, placement limits, evidence deadlines, platform fee, campaign reserve account, payout accounts, consent records, campaign manager role, evidence fingerprint.
- Option 1 ends mid-table in section 15, in Drive and in the project copy.

## Technical decisions

Mark accepted T1 to T7 with the plan on 2026-12-25. T8 to T11 were made during the build, and Mark can change them. Records are in `docs/decisions`.

| ID | Decision | Reason |
| --- | --- | --- |
| T1 | Schema option 2 is the base, with option 1's composite placement constraints and audience fields added | Only option 2 can hold a balanced ledger |
| T2 | Build the ledger before placements | Accepting a placement must check and hold budget |
| T3 | One active tracking link and at most one reward obligation per placement | Prevents duplicate credits |
| T4 | Reward obligation is the authority for reward state; placement status is updated with it in one function | The Domain Model requires the two to stay separate |
| T5 | Add `expired` to placement status, `scheduled` to campaign status, `pending` to publisher status | Required by the BRD and PRD, missing from option 2 |
| T6 | Payment provider sits behind an interface, sandbox first | No provider account exists yet |
| T7 | Next.js web app with publisher, advertiser and admin areas on one Supabase backend | The PRD calls for a mobile-first web app and shared services |
| T8 | Browsers never write to tables; database functions do, and the app holds no service-role key | Closes the self-reactivation hole in both schemas |
| T9 | Changing a verified name, birth date or registration number ends verification | Not in the documents; see decision 3 |
| T10 | Test payments are off unless the local seed turns them on | A sandbox left on where real money is held would let people credit themselves |
| T11 | Places left are worked out from the campaign's money, not stored | Nobody can accept a post that cannot be paid |

## Product defaults

Mark chose to start on these on 2026-12-25. They stay editable, and most are stored in `platform_settings`. Reasons are in the plan.

| # | Question | Default in use | Needed by |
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

Money questions, open since phase 6. Until answered, the system refuses or leaves the loss where it falls:

- A publisher wins a dispute after the campaign's money has gone back. Who pays?
- A reversed reward was already withdrawn. Who covers the business's loss?

Legal questions, needed before the first paid campaign:

- Do paid Status posts from personal accounts breach WhatsApp's ban on non-personal use?
- Does each campaign need ARCON approval, and who applies?
- Does holding advertiser and publisher balances need a CBN licence?

## Tests performed

Run 2026-12-25 against a local Supabase built from the migrations:

| Check | Result |
| --- | --- |
| Clean database builds from the 20 migrations | Pass |
| Types, lint, production build | Pass |
| Access, account, money and placement rules, including simultaneous taps (`npm test`) | 119 of 119 pass |
| Sign-up to a paid withdrawal in a phone-sized Chromium (`npm run test:e2e`) | 11 of 11 pass |
| Checks workflow on GitHub | Not run yet |
| Feed on a simulated slow connection, before the new look (50 KB/s limit, 400 ms delay, slowed processor) | Content in 2.3 s and 186 KB on the first visit, 0.8 s after that. One run |
| Feed query with 1,000 matching open campaigns, before search and categories | About 0.27 s |
| Real phones, real Nigerian networks | Not tested |

Schema comparison, before the build:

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

## Dependencies and integrations

| Dependency | Status |
| --- | --- |
| GitHub repository | Mydasihit/Private-Network, work is on branches, see Stage |
| Supabase project | `pmbazumraznjkjjhfwyf`, created by Mark on 2026-12-25. Nothing applied yet; first confirm it is new and empty. See `supabase/hosted/README.md` |
| Vercel project | Approved, not created; follows the database. Free plan |
| Paystack | No account confirmed; payouts need a registered business |
| Email for sign-up codes | Works in the local test inbox. A live provider is not chosen |
| SMS | Not chosen, not built |
| Short domain for tracking links | Not chosen |
| Creator Network, DOS engines | External references and outgoing events only in V1 |
