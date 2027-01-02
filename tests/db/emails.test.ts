import { createHash, randomBytes, randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { sendWaiting } from "@/features/email/send";
import {
  anonymous, API_URL, createAdvertiser, createPerson, createStaff, must, passHours, PASSWORD, pool, PUBLISHABLE_KEY, runningCampaign,
  submittedPlacement, verifiedPublisher, type Person,
} from "../support";

const key = randomBytes(32).toString("hex");
const settings = { supabaseUrl: API_URL, supabaseKey: PUBLISHABLE_KEY, jobKey: key, resendKey: "re_test", site: "https://example.test", from: "Private Network <hello@example.test>" };
type Mail = { to: string[]; subject: string; html: string; text: string; headers?: Record<string, string>; from: string };
let sent: (Mail & { key: string })[];
let answer: (mail: Mail) => Response;
const real = globalThis.fetch;

const queued = async (p: Person) =>
  (await pool.query("select title, body, email_type, email_status, last_error from private.emails where user_id = $1 order by created_at, title", [p.id])).rows;
const titles = async (p: Person) => (await queued(p)).map((e) => e.title);
const queue = (p: Person, type: string, title: string, link = "/publisher") =>
  pool.query("select private.queue_email($1, $2, $3, 'Words', $4)", [p.id, type, title, link]);
const limit = (n: number) => pool.query("update platform_settings set value = to_jsonb($1::int) where key = 'email_daily_limit'", [n]);
const due = () => pool.query("update private.emails set next_try_at = now()");

let staff: Person;
beforeAll(async () => {
  staff = await createStaff("administrator");
  await pool.query("insert into private.backup_key (key_hash) values ($1) on conflict (only_one) do update set key_hash = excluded.key_hash",
    [createHash("sha256").update(key).digest()]);
});
beforeEach(async () => {
  await pool.query("delete from private.emails");
  sent = [];
  answer = () => Response.json({ id: randomUUID() });
  vi.stubGlobal("fetch", async (url: string | URL | Request, init?: RequestInit) => {
    if (!String(url).startsWith("https://api.resend.com")) return real(url, init);
    const mail = JSON.parse(String(init!.body)) as Mail;
    const response = answer(mail);
    if (response.ok) sent.push({ ...mail, key: (init!.headers as Record<string, string>)["idempotency-key"] });
    return response;
  });
});
afterEach(() => vi.unstubAllGlobals());
afterAll(async () => {
  await limit(80);
  await pool.query("delete from private.backup_key; delete from private.emails; delete from private.email_job");
  await pool.end();
});

describe("what gets an email", () => {
  it("follows a post from sign-up to the reward, and tells staff what to do", async () => {
    const p = await verifiedPublisher(staff);
    const { business, opportunity } = await runningCampaign(staff);
    await submittedPlacement(p, opportunity);
    const { rows } = await pool.query("select id from placements where publisher_id = $1", [p.publisherId]);
    await must(staff.client.rpc("review_placement", { p_placement_id: rows[0].id, p_decision: "approved", p_note: "" }));
    expect((await titles(p)).sort()).toEqual(["New campaign for you", "Welcome to Private Network", "You are verified", "You accepted December jollof", "You earned ₦300"].sort());
    const accepted = (await queued(p)).find((e) => e.title.startsWith("You accepted"))!;
    expect(accepted.body).toMatch(/before \w{3} \d{1,2} \w{3}, \d{1,2}:\d{2} [AP]M\. You earn ₦300 once/);
    expect(await titles(business)).toEqual(expect.arrayContaining(
      ["Welcome to Private Network", "You are verified", "Your top-up arrived", "We are reviewing your campaign", "Your campaign was approved"]));
    // One email covers each kind of work, and the app still lists every item.
    expect((await titles(staff)).filter((t) => t === "A campaign to review")).toHaveLength(1);
    expect(await titles(staff)).toEqual(expect.arrayContaining(["A person to verify", "A business to verify", "A post to check"]));
  });

  it("reminds people once, when the screenshot can be taken and before time runs out", async () => {
    const p = await verifiedPublisher(staff);
    const { opportunity } = await runningCampaign(staff);
    const { data: id } = await must(p.client.rpc("accept_opportunity", { p_opportunity_id: opportunity, p_expected_reward: 300 }));
    const remind = async () => {
      await pool.query("select private.send_reminders()");
      await pool.query("select private.send_reminders()");
      return (await titles(p)).filter((t) => /^(Post soon|Take your|Last chance)/.test(t));
    };
    expect(await remind()).toEqual([]);
    await pool.query("update placements set evidence_due_at = now() + interval '15 hours' where id = $1", [id]);
    expect(await remind()).toEqual(["Post soon to keep your place"]);
    await must(p.client.rpc("mark_posted", { p_placement_id: id! }));
    await passHours(id!, 13);
    expect((await remind()).slice(1)).toEqual(["Take your screenshot now"]);
    await passHours(id!, 21);
    expect((await remind()).slice(2)).toEqual(["Last chance to send your screenshot"]);
  });

  it("says when a password changes or an account is suspended, without the staff reason", async () => {
    const p = await createPerson("account");
    await must(p.client.auth.updateUser({ password: `${PASSWORD}!` }));
    await must(staff.client.rpc("set_account_status", { p_user_id: p.id, p_suspend: true, p_reason: "Secret reason" }));
    await pool.query("select private.queue_email($1, 'placement', 'Not for a suspended person', null, '/')", [p.id]);
    await sendWaiting(settings, 0);
    expect(sent.filter((m) => m.to[0] === p.email).map((m) => m.subject).sort()).toEqual(["Your account is suspended", "Your password was changed"]);
    expect(JSON.stringify(sent)).not.toContain("Secret reason");
  });

  it("never lets a broken email stop the work", async () => {
    await pool.query("alter table private.emails rename to emails_away");
    try {
      const business = await createAdvertiser("unbothered");
      expect(business.advertiserId).toBeTruthy();
    } finally {
      await pool.query("alter table private.emails_away rename to emails");
    }
  });
});

describe("sending", () => {
  it("sends once, with a safe link and no markup from people", async () => {
    const p = await createPerson("once");
    await queue(p, "withdrawal", "<b>Paid</b> & done", "//evil.test");
    expect(await sendWaiting(settings, 0)).toBe(1);
    expect(await sendWaiting(settings, 0)).toBe(0);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ to: [p.email], from: settings.from, subject: "<b>Paid</b> & done" });
    expect(sent[0].html).not.toContain("<b>Paid");
    expect(sent[0].html + sent[0].text).not.toContain("evil.test");
    expect(sent[0].text).toContain("https://example.test/");
    expect(sent[0].headers).toBeUndefined();
  });

  it("keeps emails when Resend is unavailable, and gives up on ones it can never send", async () => {
    const p = await createPerson("later");
    await queue(p, "payment", "First");
    await queue(p, "payment", "Second");
    answer = () => Response.json({ name: "daily_quota_exceeded" }, { status: 429 });
    await sendWaiting(settings, 0);
    expect((await queued(p)).map((e) => e.email_status)).toEqual(["waiting", "waiting"]);
    expect((await must(staff.client.rpc("email_health").single())).data).toMatchObject({ waiting: 2, problem: expect.stringContaining("limit is used up") });
    await due();
    answer = (mail) => (mail.subject === "First" ? Response.json({ name: "validation_error" }, { status: 422 }) : Response.json({ id: "x" }));
    await sendWaiting(settings, 0);
    expect((await queued(p)).map((e) => [e.title, e.email_status])).toEqual([["First", "failed"], ["Second", "sent"]]);
    expect((await must(staff.client.rpc("email_health").single())).data).toMatchObject({ waiting: 0, failed: 1, sent_today: 1, problem: null });
  });

  it("repeats with the same key when a run dies before reporting", async () => {
    const p = await createPerson("died");
    await queue(p, "payment", "Only once");
    await must(anonymous().rpc("claim_emails", { p_key: key, p_most: 10 }));
    expect(await sendWaiting(settings, 0)).toBe(0);
    await pool.query("update private.emails set claimed_at = now() - interval '11 minutes'");
    expect(await sendWaiting(settings, 0)).toBe(1);
    expect(sent[0].key).toBe((await pool.query("select id from private.emails")).rows[0].id);
  });

  it("puts money first and never lets new campaigns use the whole day", async () => {
    const p = await createPerson("limit");
    await limit(4);
    for (const n of [1, 2, 3, 4, 5]) await queue(p, "opportunity", `Campaign ${n}`);
    await sendWaiting(settings, 0);
    await sendWaiting(settings, 0);
    expect(sent).toHaveLength(2);
    for (const n of [1, 2, 3]) await queue(p, "withdrawal", `Money ${n}`);
    await sendWaiting(settings, 0);
    expect(sent.slice(2).map((m) => m.subject)).toEqual(["Money 1", "Money 2"]);
    await limit(80);
  });

  it("drops old news", async () => {
    const p = await createPerson("old");
    await queue(p, "opportunity", "Yesterday's campaign");
    await queue(p, "payment", "Money");
    await pool.query("update private.emails set created_at = now() - interval '2 days'");
    await sendWaiting(settings, 0);
    expect(sent.map((m) => m.subject)).toEqual(["Money"]);
  });

  it("does nothing but say so without a Resend key", async () => {
    await queue(await createPerson("nokey"), "payment", "Waits");
    expect(await sendWaiting({ ...settings, resendKey: undefined }, 0)).toBe(0);
    expect((await must(staff.client.rpc("email_health").single())).data).toMatchObject({ waiting: 1, problem: "RESEND_API_KEY is not set in Netlify." });
  });

  it("refuses anyone without the job key", async () => {
    for (const client of [anonymous(), staff.client]) {
      expect((await client.rpc("claim_emails", { p_key: randomBytes(32).toString("hex"), p_most: 1 })).error?.code).toBe("42501");
      expect((await client.rpc("finish_emails", { p_key: "", p_results: [] })).error?.code).toBe("42501");
    }
    expect((await (await createPerson("nobody")).client.rpc("email_health")).error).toBeTruthy();
    expect((await (await createPerson("nobody")).client.rpc("send_test_email")).error).toBeTruthy();
  });
});

describe("choices", () => {
  it("stops only what the link names, and never the money", async () => {
    const p = await createPerson("stop");
    await queue(p, "opportunity", "New");
    await sendWaiting(settings, 0);
    const link = new URL(/<(.+)>/.exec(sent[0].headers!["List-Unsubscribe"])![1]);
    await must(anonymous().rpc("stop_emails", { p_token: link.searchParams.get("person")!, p_kind: link.searchParams.get("kind")! }));
    await must(anonymous().rpc("stop_emails", { p_token: randomUUID(), p_kind: "updates" }));
    sent = [];
    await queue(p, "opportunity", "Newer");
    await queue(p, "placement", "My post");
    await queue(p, "withdrawal", "Paid");
    await sendWaiting(settings, 0);
    expect(sent.map((m) => m.subject).sort()).toEqual(["My post", "Paid"]);

    await must(p.client.rpc("save_email_choices", { p_opportunities: true, p_updates: false }));
    expect((await p.client.from("profiles").select("email_opportunities, email_updates").single()).data).toEqual({ email_opportunities: true, email_updates: false });
  });
});
