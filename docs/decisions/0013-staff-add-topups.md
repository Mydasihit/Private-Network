# 13. Staff add top-ups, and "Top up" opens WhatsApp

Date: 2026-12-27. Status: Mark decided that businesses transfer money, an administrator types in the amount and the balance goes up, and that "Top up" opens a WhatsApp chat with a message ready. The details were decided while building it, and Mark can change them. Replaces the request steps under "Top-ups" in decision 10.

## Adding money

- Businesses no longer ask in the app first. Balance shows our bank details and asks for the business name in the narration.
- Finance or an administrator picks a verified business, types the amount and the bank reference, and sees both again before saving. The balance goes up at once and the business is told.
- **The bank reference is required.** It is what stops one transfer being added twice, whether by hand or through an older request.
- `add_top_up` creates the record and confirms it with `confirm_funding`, so the ledger entries, audit record and alerts are the same as before. A repeated tap returns the first result.
- One top-up cannot be larger than "Largest payment in" under Settings, as a guard against typing slips.
- Nobody adds or undoes money for their own business.

## Correcting a mistake

- "Undo this top-up" posts the opposite ledger movement. Both stay in the ledger, and the business sees the reason.
- The bank reference can then be used again for the correct amount.
- It is refused once the business has used the money. "Record a refund" is only for money really sent back.

## Older requests

They keep their records and can still be confirmed or closed. Finance is warned when a business has one open. `start_funding` stays in the database, but no screen uses it.

## WhatsApp

- The number is a setting (`top_up_whatsapp`), not in the code. Only an administrator changes it, it is recorded, and everyone who handles money is told.
- Only people who run a verified business can read it.
- From a campaign, the message names the business, the amount missing and the campaign. It moves no money and nothing in the app waits for it.
