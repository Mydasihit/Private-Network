# 10. Bank-transfer top-ups and payouts by hand

Date: 2026-12-25. Status: in use. Mark decided the first part. The details were decided while building it, and Mark can change them.

This replaces the wallet and automatic payout parts of the BRD, PRD and plan defaults 5 and 6, and the payment and payout parts of decisions 4 and 7.

## Decided by Mark

- Businesses top up a prepaid balance, much like Meta ads. When a campaign's budget runs out, it stops.
- Businesses pay by bank transfer, and an administrator confirms it. Paystack was chosen first, then set aside the same day so the app can launch sooner.
- Publishers have no wallet. They see figures for what they earned.
- A publisher asks to withdraw, our team is alerted, sends the money by hand and records it. The publisher then sees it as paid.
- Sharing on WhatsApp is legally cleared.

## Kept underneath

The double-entry ledger and its tables, still named `wallets`, stay. Staff now move real money against those figures, so they have to be exact. No screen says "wallet".

## Top-ups

- The business gets our bank details and a short reference for the narration. "I have sent the money" alerts finance and moves nothing.
- Finance enters the amount that arrived and the bank's reference. The balance gets what arrived. A different amount needs a reason, which the business sees.
- One bank reference confirms one top-up. Nobody confirms a top-up for their own business.
- A top-up closed as not received can still be confirmed later.
- A top-up confirmed by mistake is corrected with "Record a refund".
- Only an administrator can change the account businesses pay into. It is recorded, and everyone who handles money is told.

## Withdrawals

- "Start paying" locks the request to stop a second payment, and shows the full account number. Each look is recorded.
- "Record as paid" needs the bank's reference, which the publisher sees. A bank charge can be recorded as our cost.
- If the transfer fails, or the bank sends it back later, the money returns to the person's earnings.
- We now keep full account numbers, because someone has to type them. They sit in a table no browser query can reach.
- The name on the account is typed by the person. **The real check is the name the bank shows before sending**, and the page says so.

## Campaigns

- When every place is taken, nobody new can accept. If a post is rejected, its place opens again.
- When the last of the budget is paid out, the campaign finishes by itself and the business is told.

## Test and real money

- `payment_mode` is `off`, `sandbox` or `live`. Test mode follows the same steps with a label.
- The database refuses to go live if it ever recorded a test top-up, and refuses test mode once it holds real ones.
