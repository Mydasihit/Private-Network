import type { Config } from "@netlify/functions";
import { sendWaiting } from "../../src/features/email/send";

/** Opens the front page. An app nobody has used for a while takes 3 to 4 seconds to wake up. */
async function keepWarm() {
  const response = await fetch(process.env.URL!, { signal: AbortSignal.timeout(20_000) });
  if (!response.ok) throw new Error(`The front page answered ${response.status}.`);
}

async function sendEmails() {
  const site = process.env.URL!;
  await sendWaiting({
    site,
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL!,
    supabaseKey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    jobKey: process.env.BACKUP_KEY!,
    resendKey: process.env.RESEND_API_KEY,
    from: process.env.EMAIL_FROM || `Private Network <hello@${new URL(site).hostname}>`,
    replyTo: process.env.EMAIL_REPLY_TO || undefined,
  });
}

/** Both jobs run together, so the emails cost almost nothing on top of the 20 credits a month this already used. */
export default async function everyFiveMinutes() {
  const results = await Promise.allSettled([keepWarm(), sendEmails()]);
  const failed = results.flatMap((r) => (r.status === "rejected" ? [r.reason] : []));
  if (failed.length) throw new AggregateError(failed, failed.map(String).join(" "));
}

export const config: Config = { schedule: "*/5 * * * *" };
