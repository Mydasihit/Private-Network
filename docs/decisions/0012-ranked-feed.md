# 12. Every campaign is shown, best match first

Date: 2026-12-27. Status: Mark asked for every campaign to be visible, the best matches on top, and a match % on each card. The way the % is worked out was decided during the build, and Mark can change it. Replaces the visibility rules in decision 6 and the "Great match" label in decision 9.

## Who sees what

- Publishers see every campaign that is running and has places left. Drafts and campaigns that are unapproved, paused, full or finished stay hidden.
- Still left out of a person's feed: campaigns they hid or already accepted, and campaigns our team removed them from.
- People see their own business's campaigns, last, with a note that they cannot accept them.
- "New campaign for you" notifications still go only to people who may accept.

## Who may accept

Unchanged: a verified person with contacts in one of the campaign's states, or someone our team added. The database enforces it, and the card says why someone cannot. Mark chose to keep this on 2026-12-27, so businesses only pay for the places they asked for.

## The match %

- Worked out in the database (`private.match_for`) from the audience the person declared and the audience the business asked for.
- There are up to four kinds: location, ages, interests and kinds of contacts. A kind counts when the person has any one of the values asked for.
- Location is half of the score and the other kinds share the other half. If the business asked for only one of the two, it is the whole score.
- So someone who may accept never scores below someone who may not. At equal scores, those who may accept come first, then whoever has more of the values asked for, then the campaign that ends soonest.
- Someone with no audience on record sees no %, and is asked to add it.
- The % is only as true as what the person declared. Nobody checks it. It does not measure past results.

**Added 2026-12-27, asked for by Mark:** a campaign stays in the feed after a person accepts it, with the state of their post on the card. It stays while the post is being worked on, even if the campaign is full or paused, and moves below open campaigns once the post is done. Campaigns someone marked "Not for me" stay hidden.
