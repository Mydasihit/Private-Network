# 7. Withdrawals, disputes and reversals

Date: 2026-12-25. Status: in use. The minimum, finance approval, fee and "never below zero" rules are plan defaults Mark accepted. The rest was decided during the build, and Mark can change it.

**How withdrawals are paid changed: see [decision 10](0010-topups-and-manual-payouts.md).**

## Withdrawals

- Asking moves the money from the wallet to a payout reserve at once, so it cannot be spent twice.
- The states are: requested, processing after approval, then paid or failed. A failure, rejection or cancellation returns the exact amount.
- `private.settle_payout` is the only place a payout result is recorded, and it is safe to repeat. A live provider's webhook will call it.
- If a bank returns money after we were told it arrived, `settle_payout` refuses and a person must act. The live provider work has to cover this.
- The platform pays the provider's fee, recorded as its own expense.
- Only the last four digits of a bank account are kept. The live provider will hold the rest.
- Two shared names are enough for the account to match the profile, because banks reorder names and add middle ones. In the sandbox the person types the account name. **A live provider must supply it**, or the check proves nothing.
- Everything here refuses to run unless `payment_mode` is `sandbox`.

## Disputes

- A publisher can question a final rejection. A business can question a post it paid for. Once each.
- Agreeing with a publisher pays the reward from the campaign. If the campaign has no money left, the function refuses.
- Agreeing with a business takes the reward back.
- Nobody settles a dispute about their own post or business.

## Reversals

- We take back what the wallet still holds, never more, and return it with our fee to the campaign.
- If the person already withdrew, the business gets back only our fee and what was left.
- A reversed reward cannot be paid again.

## Open questions for Mark

1. A publisher wins a dispute after the campaign's money has gone back. Who pays?
2. A reversed reward was already withdrawn. Does the platform cover the business's loss, or does the business bear it?

Until they are answered, neither case spends anyone's money without a person deciding.

## Reconciliation

- The money page compares four working records with the ledger on every visit.
- Finance records the bank or provider balance. A difference needs an explanation, and records are permanent.
- Refunds to a business's bank are sent outside the app and recorded with the bank reference.
