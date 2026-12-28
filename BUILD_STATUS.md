# Private Network: build status

Last updated: 2026-12-28
Stage: V1 is in production at https://privatenetwork-app.netlify.app since 2026-12-27, with bank-transfer top-ups and payouts by hand. `main` is the live code: every merge deploys and uses 15 of Netlify's 300 monthly credits. The private test copy was erased and its database became production, so there is no hosted test copy any more.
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
  - Every running campaign shown, best match first, with a match % and the reason when someone cannot accept (decision 12, 2026-12-27). Staff can add or remove people.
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

- Money model changed at Mark's request (decision 10):
  - Businesses pay by bank transfer with a reference, and finance confirms what arrived.
  - No wallet on any screen. Publishers see earnings, withdrawals and what was paid, with the bank reference.
  - Finance is alerted in the app, sends the money by hand and records it. A transfer the bank returns goes back to earnings.
  - A campaign stops by itself when its budget is used.

- Feed cards and the campaign page show the real image or a frame of the video, and videos play in place (2026-12-27).
- The feed keeps campaigns a person has accepted, with the state of their post (decision 12, migration 29, 2026-12-27).
- Publishers can add, change and remove a profile photo (migration 30, 2026-12-27). It is in a private bucket: only its owner and staff who read profiles can open it. It is cut to a 480 px square on the phone, which also drops location details.
- A campaign holds up to five images and videos, and each publisher chooses the one they post (decision 15, migrations 31 and 32, 2026-12-27).
- Large videos are made smaller on the business's own device before upload (decision 15). Tested in Chromium only, not yet on real phones.
- Editing a running campaign (decision 14, migration 27, 2026-12-27): audience, goal, dates, reward and number of people change at once. What people see waits for review while the approved version keeps running. People who accepted keep their terms. Moving a scheduled start date to today starts the campaign at once (migration 28).
- Admin dashboard and business balance (migration 26, 2026-12-27):
  - `/admin` is a dashboard laid out like the picture Mark sent: side menu, four number cards, a main chart, a campaigns ring, what is waiting and the latest notifications. 7 days, 30 days or 12 months. Money shows only to finance. The review list moved to `/admin/reviews`.
  - Charts are drawn in `src/features/dashboard/charts.tsx` without a chart library. Numbers come from `staff_activity` and `staff_campaign_states`, with money from the ledger.
  - Every business page shows the balance ready to spend in the header. It refreshes on each page change and on return to the app.
- Top-ups added by staff (decision 13, migration 25, 2026-12-27):
  - Finance picks a business, types the amount and bank reference, checks them and adds the money. A mistake can be undone.
  - "Top up" opens WhatsApp with a message ready. The number is under Admin, Settings.

## In progress

- Proof timing in words (2026-12-28, asked for by Mark): "Take your screenshot between 12 and 24 hours after posting." shows in the campaign's requirements, before "I have posted it", while waiting, and where the proof is sent. Wording only. Not merged, so not live.
- Home page as a scrolled 3D story (decision 16, 2026-12-27). On branch `claude/project-thread-1v2qq3`, **not merged and not live**: Mark asked to see it first. The hero shows WhatsApp, Instagram and Facebook screens at Mark's request; campaigns still run on WhatsApp Status only. Not yet tried on a real phone.
- Production hosting: `supabase/hosted/production.md`.

## Before launch

Needs Mark:

- [x] Hosting is free and the test copy was cleared, both approved by Mark on 2026-12-26.
- [ ] A Gmail account and app password for sign-up codes, typed into Supabase.
- [ ] Sign up in the live app, to become the first administrator, then enter the receiving bank account.
- [ ] Share a test image and link to WhatsApp Status from two real Android phones. If WhatsApp drops the link or words, the core flow must change.
- [ ] Final terms and privacy pages. The current ones are drafts and say so.
- [ ] Answers on ARCON advert approval and holding prepaid balances, and to the two money questions below.
- [x] WhatsApp posting is legally cleared (Mark, 2026-12-25).

Then to do:

- [ ] Put production online, then security review and load test on it
- [ ] Monitoring, and a domain when Mark wants one

Not in V1: Paystack. A started draft is in the project files under `dev/paystack-topups`.

## PRD release criteria (section 21)

Tested locally means it passes the automated tests with test money.

| Criteria | State |
| --- | --- |
| 1 to 13: profiles, campaigns, approval, discovery, saving, placements, links, proof, review, rewards | Tested locally |
| 14: advertisers can fund campaigns | Tested locally, by bank transfer that finance adds |
| 15, 16, 18: budgets, earnings, campaign performance | Tested locally |
| 17: withdrawals | Tested locally, paid by hand and recorded |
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
- Nothing in the app moves real money. Its figures are only as right as what finance enters, so compare them with the bank statement on the Money page.
- Top-ups and withdrawals wait for a person. Alerts show in the app only, not by email or phone.
- The bank balance comparison is typed in by finance. Nothing reads a real statement.
- The bank account name is typed by the person. The check that counts is the name the bank shows before sending.
- Sharing was tested with a stand-in for the phone's share menu. Whether WhatsApp keeps the image, words and link together on a Status is unknown.
- "I have posted it" is the person's word. The reviewer's check of the screenshot is the only proof.
- The proof deadline counts from accepting, not posting. Someone who posts more than 24 hours after accepting must send proof before their Status is 24 hours old; at 36 hours, the latest allowed, almost no time is left after the 12-hour wait.
- A second screenshot can be asked for after the Status is gone. The person then needs one they already took.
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
| T6 | Top-ups and payouts are confirmed by hand; a provider can be added later | Mark's choice, decision 10 |
| T7 | Next.js web app with publisher, advertiser and admin areas on one Supabase backend | The PRD calls for a mobile-first web app and shared services |
| T8 | Browsers never write to tables; database functions do, and the app holds no service-role key | Closes the self-reactivation hole in both schemas |
| T9 | Changing a verified name, birth date or registration number ends verification | Not in the documents; see decision 3 |
| T10 | Test and real money can never share a database | The payment mode refuses to switch once either kind is recorded |
| T11 | Places left are worked out from the campaign's money, not stored | Nobody can accept a post that cannot be paid |

## Product defaults

Mark chose to start on these on 2026-12-25. They stay editable, and most are stored in `platform_settings`. Reasons are in the plan.

| # | Question | Default in use | Needed by |
| --- | --- | --- | --- |
| 1 | Platform fee | Percentage on top of reward, starting at 30% (a guess) | Phase 2 |
| 2 | What the budget covers | Reward plus fee, held on acceptance | Phase 2 |
| 3 | Reward types | Fixed per approved placement only | Phase 3 |
| 4 | When rewards can be withdrawn | On approval | Phase 5 |
| 5 | Withdrawals | 1,000 naira minimum, sent by hand by finance, platform pays the bank charge | Phase 6 |
| 6 | Cancellation and refunds | Honour accepted placements, return the rest to the business's balance | Phase 3 |
| 7 | Publisher participation | Browse after onboarding, verified before first acceptance | Phase 1 |
| 8 | Minimum age | 18, date of birth required, payout name must match | Phase 1 |
| 9 | WhatsApp Status proof | Screenshot at 12 hours or later, within 48 hours of accepting, one resubmission | Phase 5 |
| 10 | Campaign visibility | Everyone sees running campaigns, ranked by match. Accepting follows the location rule plus admin changes | Phase 4 |
| 11 | Repeat participation | One placement per publisher per campaign | Phase 4 |
| 12 | Publisher details shown to advertisers | Code and city only | Phase 7 |
| 13 | Evidence retention | 90 days after the campaign closes | Phase 7 |

Money questions, open since phase 6. Until answered, the system refuses or leaves the loss where it falls:

- A publisher wins a dispute after the campaign's money has gone back. Who pays?
- A reversed reward was already withdrawn. Who covers the business's loss?

Legal questions, needed before the first paid campaign:

- Does each campaign need ARCON approval, and who applies?
- Does holding advertiser and publisher balances need a CBN licence?

## Tests performed

Screenshot wording, 2026-12-28, local Supabase: types, lint, build and `npm test` (156) passed. In `npm run test:e2e`, 24 of 25 passed; the other failed on a new check in the test itself and passed on its own after that was corrected.

Types, lint, build, `npm test` (156) and `npm run test:e2e` (25, with the new home page) passed on 2026-12-27 with migration 32. The checks below were run 2026-12-25 against a local Supabase built from the migrations:

| Check | Result |
| --- | --- |
| Clean database builds from the 21 migrations | Pass |
| Types, lint, production build | Pass |
| Access, account, money and placement rules, including simultaneous taps (`npm test`) | 125 of 125 pass |
| Sign-up to a paid withdrawal in a phone-sized Chromium (`npm run test:e2e`) | 12 of 12 pass |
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
| Supabase project | `pmbazumraznjkjjhfwyf` is production since 2026-12-27 |
| Vercel project | `private-network-test`, retired on 2026-12-27; its variables no longer point at a database |
| Paystack | Not in V1 |
| Email for sign-up codes | Works in the local test inbox. Gmail planned for production, until there is a domain |
| SMS | Not chosen, not built |
| Speed | The app runs in Ohio (Netlify free) and the database is in Ireland, so every trip to the database costs about 0.1 s. Load data in one trip: staff pages use `staffPage` in `src/lib/session.ts`. A `keep-warm` function opens the front page every 5 minutes to avoid 3 to 4 s wake-ups, at about 20 credits a month |
| Production hosting | Netlify free and Supabase free, chosen by Mark on 2026-12-26. Daily backup by a scheduled Netlify function. See docs/decisions/0011. The Netlify project privatenetwork-app is linked to this repository since 2026-12-26; its test branch build uses the test database and sits behind the team login. The backup job registers its own key while a window is open (migration 23). Restoring from a backup has not been rehearsed |
| Domain | On hold. The free Netlify address will be used |
| Creator Network, DOS engines | External references and outgoing events only in V1 |
