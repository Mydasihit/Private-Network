# 14. Businesses edit running campaigns

Date: 2026-12-27. Status: Mark decided that a business can edit a campaign while it is running. What waits for review, and how money moves, was decided while building it, and Mark can change it.

- Applies to approved campaigns that are scheduled, running or paused. A campaign in its first review cannot be edited until we finish.
- **At once:** audience, goal, end date (and start date before it starts), reward, and number of people.
- **After our review:** name, product, description, image or video, words, link, call to action and instructions. The approved version keeps running meanwhile. Otherwise someone could get harmless content approved, then swap it, and it would go out on people's own WhatsApp.
- There is one set of waiting changes per campaign (`campaign_edits`). Saving again adds to it, and a reviewer who looked at an older version has to look again. The business can take it back.
- People who already accepted keep the reward, content and link they agreed to.
- **Budget:** only places still open are priced again, at the fee the campaign was approved with. The business sees the difference before it is taken from the balance or returned. The number of people cannot go below those who already accepted.
- Cutting a campaign down to posts already paid finishes it.
- Budget, date and audience changes are recorded in `audit_logs`, and review decisions in `administrative_actions`.
