# 6. Placements, links and rewards

Date: 2026-12-25. Status: in use. The reward, deadline, one-per-person and 12-hour rules are plan defaults Mark accepted. The rest was decided during the build, and Mark can change it.

## Matching

Who sees a campaign and how the score works changed in decision 12.

- One opportunity per campaign. It opens, pauses and closes with the campaign.
- Contacts in one of the campaign's states are required. Ages, interests and kinds of contacts raise the score. The card shows only what really matched.
- Staff can add someone the rules left out, or remove someone who has not accepted.
- People never see campaigns from a business they belong to.
- Campaigns become visible once a profile is sent for review. Accepting needs verification.

## Accepting

- `accept_opportunity` does everything in one transaction: checks, holds reward plus fee, copies the agreed terms, creates the placement and its link. A second tap returns the same placement.
- Places left are worked out from the money left, never stored, so nobody can accept a post that cannot be paid.
- The agreed reward and content are copied to the placement. Later changes do not affect it.
- Someone who gives up a place can accept again. Someone rejected or out of time cannot.

## Time

- The deadline is 48 hours after accepting, or 36 hours after posting if that is later (chosen by Mark on 2026-12-28, migration 33). Posting must happen within 36 hours of accepting. The change gives late posters the whole 12 to 24 hour window for the screenshot. The money can stay held up to 24 hours longer.
- A second screenshot gets a new 48 hours.
- `private.advance_placements()` runs every 10 minutes and frees places that ran out of time.

## Links

- `/l/<code>` redirects to the business's page. Codes are 10 random characters.
- Link previews, crawlers and prefetches are not counted. WhatsApp fetches every shared link, so counting those would be wrong.
- "Different visitors" uses a random cookie that lasts 30 days and is sent only to that one link. We store no address or device. People who block cookies count again each time, so it is an estimate.
- Anyone who knows a code can inflate its clicks. That is why clicks never pay, and screens say they are not reach.
- Links keep working after a placement ends, but stop counting if it was given up.

## Proof and rewards

- Status views cannot be read by any app, so a person checks each screenshot.
- The file's fingerprint is compared with every earlier screenshot. A match warns the reviewer. It does not catch edited copies.
- Staff cannot decide on their own post or on a campaign from their own business.
- Approval pays at once: one obligation per placement and one ledger entry with a fixed key, so it cannot pay twice.
- A final rejection frees the held money for someone else.

## Sharing

The person shares from their phone's own menu. WhatsApp may drop the words when a file is shared, so the words are copied separately and the file can also be saved. **Not yet tested on a real phone.**
