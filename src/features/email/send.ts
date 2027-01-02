import { render, type Waiting } from "./template";

type Result = { id: string; outcome: "sent" | "later" | "refused"; detail?: string; error?: string };
type Settings = { supabaseUrl: string; supabaseKey: string; jobKey: string; resendKey?: string; site: string; from: string; replyTo?: string };

const PER_RUN = 40;
const PAUSE = 150; // Resend allows 10 calls a second.
const STOP_AFTER = 18_000; // Netlify stops a scheduled function at 30 seconds.

/** Collects waiting emails, hands them to Resend and reports back. Logs never hold an address or a message. */
export async function sendWaiting(s: Settings, pause = PAUSE) {
  const started = Date.now();
  const call = (name: string, body: object) => fetch(`${s.supabaseUrl}/rest/v1/rpc/${name}`, {
    method: "POST", signal: AbortSignal.timeout(8_000),
    headers: { apikey: s.supabaseKey, "content-type": "application/json" }, body: JSON.stringify({ p_key: s.jobKey, ...body }),
  });
  const finish = async (p_results: Result[], p_problem: string | null) => {
    const done = await call("finish_emails", { p_results, p_problem });
    if (!done.ok) throw new Error(`Could not record what was sent, status ${done.status}`);
  };

  if (!s.resendKey) {
    await finish([], "RESEND_API_KEY is not set in Netlify.");
    return 0;
  }
  const claimed = await call("claim_emails", { p_most: PER_RUN });
  if (!claimed.ok) throw new Error(`Could not collect emails, status ${claimed.status}`);
  const emails = (await claimed.json()) as Waiting[];

  const results: Result[] = [];
  let problem: string | null = null;
  for (const email of emails) {
    if (problem || Date.now() - started > STOP_AFTER) {
      results.push({ id: email.id, outcome: "later", error: problem ?? "Out of time" });
      continue;
    }
    if (results.length) await new Promise((next) => setTimeout(next, pause));
    const { headers, ...message } = render(email, s.site);
    try {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST", signal: AbortSignal.timeout(6_000),
        // The same key within a day never sends twice, even if this job dies before it can report.
        headers: { authorization: `Bearer ${s.resendKey}`, "content-type": "application/json", "idempotency-key": email.id },
        body: JSON.stringify({ from: s.from, to: [email.to], reply_to: s.replyTo, ...message, headers, tags: [{ name: "type", value: email.type }] }),
      });
      const answer = (await response.json().catch(() => ({}))) as { id?: string; name?: string };
      if (response.ok) results.push({ id: email.id, outcome: "sent", detail: answer.id });
      // It already went out, and its words changed in between.
      else if (response.status === 409 && answer.name === "invalid_idempotent_request") results.push({ id: email.id, outcome: "sent" });
      else if (response.status === 400 || response.status === 422) results.push({ id: email.id, outcome: "refused", error: answer.name ?? `Status ${response.status}` });
      else {
        // A wrong key, an unverified domain or a used-up limit stops every email, so stop asking for now.
        if (response.status !== 409) problem = explain(response.status, answer.name);
        results.push({ id: email.id, outcome: "later", error: answer.name ?? `Status ${response.status}` });
      }
    } catch {
      problem = "Resend did not answer.";
      results.push({ id: email.id, outcome: "later", error: problem });
    }
  }
  await finish(results, problem);
  return results.filter((r) => r.outcome === "sent").length;
}

function explain(status: number, name?: string) {
  if (name?.includes("quota")) return "Resend's email limit is used up. Waiting emails go when it resets.";
  if (status === 401 || name?.includes("api_key")) return "Resend refused the key. Check RESEND_API_KEY in Netlify.";
  if (status === 403) return "Resend refused to send. Check that the domain is verified in Resend.";
  if (status === 429) return "Too many emails at once. The rest go in a few minutes.";
  return `Resend answered with status ${status}.`;
}
