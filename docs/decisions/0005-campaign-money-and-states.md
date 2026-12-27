# 5. Campaign money and states

Date: 2026-12-25. Status: in use. The fee, cancellation and reward rules are plan defaults Mark accepted. The rest was decided during the build, and Mark can change it.

## From the plan

- The advertiser pays the reward plus a fee, 30% to start, for each approved post.
- Cancelling stops new acceptances, keeps money for accepted placements and returns the rest to the wallet.
- One fixed reward per campaign. No payment for clicks.

## Decided during the build

- The budget is not typed in. It is people sharing × (reward + fee), so the two can never disagree.
- The whole budget moves from the wallet to the campaign when it is sent for review, not when it is approved. Reviewers then only see campaigns that can pay. Rejection returns it.
- The person must have seen the exact total that is charged. If the fee changes in between, they are asked again.
- A campaign can only be edited as a draft or after a rejection.
- A business cannot restart a campaign our team paused.
- States limit who can take part. Ages, interests and kinds of contacts only improve the match.
- Up to five images and videos per campaign, on WhatsApp Status, up to 16 MB each after we make them smaller (decision 15).

## How it runs

`private.advance_campaigns()` runs every 10 minutes through `pg_cron`. It starts campaigns on their first day and finishes them after their last, Lagos time.
