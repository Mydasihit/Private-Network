# 18. Emails

Date: 2027-01-02. Status: built, waiting for Mark to set up Resend and approve it for the live site.

## How it works

1. Every row in `notifications` also becomes a row in `private.emails`, by a trigger. New kinds of notification get an email with no extra work.
2. The `keep-warm` job on Netlify, every five minutes, collects what is waiting, sends it through Resend and reports back. It shares that job to save credits.
3. The job proves itself with `BACKUP_KEY`, as the daily backup does. The Resend key lives only in Netlify. The app still has no service-role key.

Sign-up and password codes do not use this. Supabase sends them at once through its own SMTP setting.

## Choices

- **An email can never stop the work it is about.** A fault in queueing is a warning.
- **Nothing is sent twice.** Resend gets the row's id as its idempotency key.
- **Limits.** Resend's free plan stops at 100 a day, codes included. The app stops at 80 (`email_daily_limit`, in Settings). Money and security go first, and new campaigns use half at most.
- **Staff get one email an hour for each kind of work.** The app lists every item.
- **People can turn off** new campaigns, and posts and campaigns. Money, security and account emails always go.
- **Old news is dropped** after one day for new campaigns and three days for the rest.
- **The reason staff give for a suspension is never sent.**
- **Reminders** go when the screenshot can be taken, 3 hours before proof is due, and 6 hours before the last time to post.

## Limits

- Emails can take five minutes, and up to ten for reminders.
- "Sent" means Resend accepted it. Bounces show in Resend, not in the app.
- The privacy notice has to name Resend as a company that handles email addresses. The lawyer needs to know.
