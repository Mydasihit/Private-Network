# 4. Ledger posting and test payments

Date: 2026-12-25. Status: in use. The ledger follows the documents and the plan. The two funding rules at the end are new, so Mark can change them.

**How money is paid in changed: see [decision 10](0010-topups-and-manual-payouts.md).**

## Decision

- One function, `private.post_transaction`, moves money. It refuses entries that do not balance, reused keys and wallets going below zero. A check at commit refuses unbalanced rows from any other route too.
- Ledger rows cannot be changed or deleted. A correction is a new transaction.
- No balance is stored. Each is worked out from entries.
- `private.settle_funding` is the only way a payment becomes wallet money. It checks the amount and can be called repeatedly without crediting twice. A live provider's webhook will call it.
- `payment_mode` is off by default. Only `supabase/seed.sql`, used for local development, turns on the sandbox. Switching it on where real money is held would let people credit themselves.

## Rules we added

- A business must be verified before it can add money.
- One payment is from ₦100 to ₦10,000,000. Both limits are settings.

## Still open

- What the provider charges on funding, and who pays it. The full amount is credited for now.
- Balances add up every entry of an account. That is fine for a pilot, and needs a checkpoint table if one account reaches hundreds of thousands of entries.
