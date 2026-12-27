# 1. Schema option 2 is the base

Date: 2026-12-25. Status: accepted by Mark.

## Context

The project has two database schema documents. We loaded both into a throwaway database. Option 1 cannot record platform or clearing accounts, so its ledger cannot balance. Option 2 can, but it accepts a placement that uses another campaign's content.

## Decision

Option 2 is the base. From option 1 we take the constraints that tie a placement to its own campaign, the audience size and language fields, and reward rule versions.

We also added what neither had: content ownership and rights, campaign destination and terms, placement limits, evidence deadlines, platform fee, campaign reserve account, payout accounts, consent records, notifications, campaign manager assignments and outgoing events.

## Consequences

- Deletes never cascade. Evidence, reviews and history cannot vanish with a placement.
- "Saved" is a date on a match, not a status, so accepting does not erase it.
- Audience `source_type` is one fixed list: declared, verified, inferred, historical.
- Finance and campaign tables exist but nobody can read or write them until their phase adds access rules.
