import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  anonymous, content, createStaff, draftCampaign, must, passHours, pool, uploadPixel, uploadProof, verifiedAdvertiser, verifiedPublisher,
  type Client, type Person, type Publisher,
} from "../support";

const KEY = "local-click-key-0000000000000000000000000000";
let staff: Person;
beforeAll(async () => { staff = await createStaff("administrator"); });
afterAll(() => pool.end());

type Result = { error: { message: string } | null };
const message = async (call: PromiseLike<Result>) => (await call).error?.message;
const one = async (sql: string, ...values: unknown[]) => (await pool.query(sql, values)).rows[0];
/** Set aside, held and spent: first in all, then the part for clicks. */
const budget = async (id: string) => {
  const r = await one(`select allocated_amount a, reserved_amount r, spent_amount s, click_allocated ca, click_reserved cr, click_spent cs
    from campaign_budgets where campaign_id = $1`, id);
  return [[r.a, r.r, r.s].map(Number), [r.ca, r.cr, r.cs].map(Number)];
};
const balance = async (a: { advertiserId: string; client: Client }) =>
  Number((await must(a.client.rpc("advertiser_balance", { p_advertiser_id: a.advertiserId }).single())).data!.available);
const earnings = async (p: Person) => {
  const { data } = await must(p.client.rpc("publisher_earnings").single());
  return [data!.available, data!.waiting, data!.lifetime].map(Number);
};
const settle = () => pool.query("select private.settle_clicks()");
const shown = async (p: Person, opportunity: string) => (await must(p.client.rpc("publisher_opportunity", { p_opportunity_id: opportunity }).single())).data!;

/** 300 naira a post for `people`, and 20 a click for `clicks`, each with the 30% fee: 390 and 26. */
async function clickCampaign({ people = 10, clicks = 10, spare = 0 } = {}) {
  const total = 390 * people + 26 * clicks;
  const business = await verifiedAdvertiser(staff, total + spare);
  const id = await draftCampaign(business);
  await must(business.client.rpc("save_campaign_budget", { p_campaign_id: id, p_reward: 300, p_placements: people, p_click_pay: 20, p_clicks: clicks }));
  await must(business.client.rpc("submit_campaign", { p_campaign_id: id, p_expected_total: total }));
  await must(staff.client.rpc("decide_campaign", { p_campaign_id: id, p_approve: true }));
  return { business, id, opportunity: (await one("select id from distribution_opportunities where campaign_id = $1", id)).id as string };
}
const accept = (p: Person, opportunity: string, clickPay = 20) =>
  p.client.rpc("accept_opportunity", { p_opportunity_id: opportunity, p_expected_reward: 300, p_expected_click_pay: clickPay || undefined });
async function accepted(opportunity: string) {
  const p = await verifiedPublisher(staff);
  const { data } = await must(accept(p, opportunity));
  const { c } = await one("select tracking_code c from tracking_links where placement_id = $1", data);
  return { p, placement: data!, code: c as string };
}
const click = (code: string, over: { visitor?: string; network?: string; key?: string; as?: Client } = {}) =>
  must((over.as ?? anonymous()).rpc("visit_link", {
    p_code: code, p_visitor: over.visitor ?? randomUUID(), p_count: true, p_network: over.network ?? randomUUID(), p_key: over.key ?? KEY }));
const clicks = async (code: string, n: number) => { for (let i = 0; i < n; i++) await click(code); };
const unpaid = async (placement: string) => (await pool.query(`select e.event_metadata ->> 'unpaid' r from tracking_events e
  join tracking_links l on l.id = e.tracking_link_id where l.placement_id = $1 and e.event_metadata ? 'unpaid' order by e.occurred_at`, [placement])).rows.map((r) => r.r);
const mine = async (who: Person, placement: string) => (await must(who.client.rpc("placement_clicks", { p_placement_id: placement }).single())).data!;
async function post(p: Publisher, placement: string, views = 200) {
  await must(p.client.rpc("mark_posted", { p_placement_id: placement }));
  await passHours(placement, 13);
  await must(p.client.rpc("submit_evidence", { p_placement_id: placement, p_storage_path: await uploadProof(p), p_views: views }));
}
const review = (placement: string, decision: "approved" | "rejected") =>
  must(staff.client.rpc("review_placement", { p_placement_id: placement, p_decision: decision, p_note: "note" }));
/** Everything after the campaign's money moved still adds up. Other tests share the ledger, so this covers them too. */
const booksAgree = async () => {
  for (const row of (await must(staff.client.rpc("finance_checks"))).data!) expect(row.actual, row.name).toBe(row.expected);
};

describe("budgets for posts and clicks", () => {
  it("are set aside together, shown apart, and stay optional", async () => {
    const { business, id, opportunity } = await clickCampaign();
    expect(await budget(id)).toEqual([[4160, 0, 0], [260, 0, 0]]);
    expect((await must(business.client.rpc("campaign_summary", { p_campaign_id: id }).single())).data)
      .toMatchObject({ reward: 300, fee: 90, click_pay: 20, click_fee: 6, clicks: 10, posts_total: 3900, clicks_total: 260, total: 4160, set_aside: 4160 });
    const p = await verifiedPublisher(staff);
    expect(await shown(p, opportunity)).toMatchObject({ reward: 300, click_pay: 20, click_limit: 30, clicks_left: 10, places_left: 10, carousel: false });

    const plain = await verifiedAdvertiser(staff, 3900);
    const draft = await draftCampaign(plain);
    const save = (pay?: number, n?: number) => plain.client.rpc("save_campaign_budget", { p_campaign_id: draft, p_reward: 300, p_placements: 10, p_click_pay: pay, p_clicks: n });
    expect(await message(save(20))).toContain("budget for clicks");
    expect(await message(save(undefined, 5))).toContain("each click");
    await must(save(20, 5));
    await must(save()); // clicks unselected again
    expect((await must(plain.client.rpc("campaign_summary", { p_campaign_id: draft }).single())).data).toMatchObject({ click_pay: null, clicks: null, total: 3900 });
  });

  it("go back whole when the campaign is rejected, and are set aside again", async () => {
    const business = await verifiedAdvertiser(staff, 4160);
    const id = await draftCampaign(business);
    await must(business.client.rpc("save_campaign_budget", { p_campaign_id: id, p_reward: 300, p_placements: 10, p_click_pay: 20, p_clicks: 10 }));
    await must(business.client.rpc("submit_campaign", { p_campaign_id: id, p_expected_total: 4160 }));
    await must(staff.client.rpc("decide_campaign", { p_campaign_id: id, p_approve: false, p_reason: "Blurry" }));
    expect(await budget(id)).toEqual([[0, 0, 0], [0, 0, 0]]);
    expect(await balance(business)).toBe(4160);
    await must(business.client.rpc("submit_campaign", { p_campaign_id: id, p_expected_total: 4160 }));
    expect(await budget(id)).toEqual([[4160, 0, 0], [260, 0, 0]]);
  });

  it("cannot be sold before the server can prove clicks", async () => {
    const business = await verifiedAdvertiser(staff);
    const id = await draftCampaign(business);
    const { rows } = await pool.query("delete from private.click_key returning key_hash");
    try {
      expect(await message(business.client.rpc("save_campaign_budget", { p_campaign_id: id, p_reward: 300, p_placements: 10, p_click_pay: 20, p_clicks: 10 }))).toContain("not open yet");
      expect((await must(business.client.rpc("campaign_summary", { p_campaign_id: id }).single())).data!.clicks_offered).toBe(false);
    } finally {
      await pool.query("insert into private.click_key (key_hash) values ($1)", [rows[0].key_hash]);
    }
  });

  it("never spend each other's money", async () => {
    const { id, opportunity } = await clickCampaign({ people: 1, clicks: 3 });
    const { placement, code } = await accepted(opportunity);
    await clicks(code, 5);
    expect(await budget(id)).toEqual([[468, 468, 0], [78, 78, 0]]);
    expect(await unpaid(placement)).toEqual(["budget", "budget"]);
    expect(await message(accept(await verifiedPublisher(staff), opportunity))).toContain("All places are taken");

    // Clicks run out, posts do not: people can still accept, and see that no click money is left.
    const other = await clickCampaign({ people: 5, clicks: 1 });
    await clicks((await accepted(other.opportunity)).code, 1);
    expect(await shown(await verifiedPublisher(staff), other.opportunity)).toMatchObject({ clicks_left: 0, places_left: 4, available: true });
    await accepted(other.opportunity);
  });
});

describe("which clicks earn", () => {
  it("needs a new visitor, our own server, someone else, and few from one connection", async () => {
    const { opportunity, business, id } = await clickCampaign({ clicks: 100 });
    const { p, placement, code } = await accepted(opportunity);
    await click(code, { visitor: "ada" });
    await pool.query("update tracking_events set occurred_at = occurred_at - interval '1 hour' where anonymous_visitor_id = 'ada'");
    await click(code, { visitor: "ada" });
    await click(code, { key: "guess" });
    await must(anonymous().rpc("visit_link", { p_code: code, p_visitor: randomUUID(), p_count: true })); // straight to the database
    await click(code, { as: p.client });
    await click(code, { as: business.client });
    for (let i = 0; i < 4; i++) await click(code, { network: "cafe" });
    expect(await unpaid(placement)).toEqual(["unproven", "unproven", "own", "own", "network"]);
    expect(await mine(p, placement)).toMatchObject({ counted: 4, amount: 80, pay: 20, most: 30, state: "open", ends_at: null });
    expect((await must(p.client.rpc("placement_visits", { p_placement_id: placement }).single())).data!.clicks).toBe(10);
    expect((await budget(id))[1]).toEqual([2600, 104, 0]);
    expect((await earnings(p))[1]).toBe(80);
  });

  it("holds the limits when many arrive together", async () => {
    const { opportunity, id } = await clickCampaign({ clicks: 5 });
    const { placement, code } = await accepted(opportunity);
    await Promise.all([...Array(12)].map(() => click(code)));
    await Promise.all([1, 2, 3].map(() => click(code, { visitor: "same" })));
    expect((await budget(id))[1]).toEqual([130, 130, 0]);
    expect(await unpaid(placement)).not.toContain("error");

    const wide = await clickCampaign({ clicks: 100 });
    const second = await accepted(wide.opportunity);
    await pool.query("update placements set click_limit = 3 where id = $1", [second.placement]);
    await Promise.all([...Array(6)].map(() => click(second.code)));
    expect((await budget(wide.id))[1]).toEqual([2600, 78, 0]);
    expect(await unpaid(second.placement)).toEqual(["post_limit", "post_limit", "post_limit"]);
  });

  it("stops 24 hours after posting, and pays nothing on a campaign without clicks", async () => {
    const { opportunity } = await clickCampaign();
    const { p, placement, code } = await accepted(opportunity);
    await must(p.client.rpc("mark_posted", { p_placement_id: placement }));
    await click(code);
    await passHours(placement, 25);
    await click(code);
    expect(await unpaid(placement)).toEqual(["ended"]);
    expect((await mine(p, placement)).counted).toBe(1);
  });

  it("asks again when the pay for clicks is not what the person saw", async () => {
    const { opportunity } = await clickCampaign();
    const p = await verifiedPublisher(staff);
    expect(await message(accept(p, opportunity, 25))).toContain("reward has changed");
    expect(await message(p.client.rpc("accept_opportunity", { p_opportunity_id: opportunity, p_expected_reward: 300 }))).toContain("reward has changed");
  });
});

describe("paying for clicks", () => {
  it("waits for approval, the 24 hours and the hold, then pays once", async () => {
    const { opportunity, id, business } = await clickCampaign();
    const { p, placement, code } = await accepted(opportunity);
    await post(p, placement);
    await clicks(code, 4);
    await review(placement, "approved");
    expect(await earnings(p)).toEqual([300, 80, 300]);
    await clicks(code, 1); // still up, so it still counts
    await passHours(placement, 24);
    await settle();
    expect(await earnings(p)).toEqual([300, 100, 300]);
    await passHours(placement, 72);
    await Promise.all([settle(), settle()]);
    await settle();
    expect(await earnings(p)).toEqual([400, 0, 400]);
    expect(await budget(id)).toEqual([[4160, 0, 520], [260, 0, 130]]);
    expect(await mine(p, placement)).toMatchObject({ counted: 5, amount: 100, state: "settled" });
    expect(Number((await one("select count(*) n from click_rewards where placement_id = $1 and network is not null", placement)).n)).toBe(0);
    expect((await must(business.client.rpc("campaign_results", { p_campaign_id: id }).single())).data).toMatchObject({ paid_clicks: 5, click_cost: 130, spent: 520, held: 0, remaining: 3640 });
    expect((await must(business.client.rpc("campaign_posts", { p_campaign_id: id }))).data![0]).toMatchObject({ paid_clicks: 5, clicks: 5 });
    await booksAgree();
  });

  it("sends odd clicks to a person, who pays or refuses them", async () => {
    const { opportunity, id } = await clickCampaign({ clicks: 100 });
    const [good, bad] = [await accepted(opportunity), await accepted(opportunity)];
    for (const { p, placement, code } of [good, bad]) {
      await post(p, placement, 15);
      await clicks(code, 10); // two in three viewers
      await review(placement, "approved");
      await passHours(placement, 100);
    }
    await settle();
    expect((await mine(good.p, good.placement)).state).toBe("review");
    expect((await must(staff.client.rpc("placement_flags", { p_placement_id: good.placement }))).data).toContain("clicks_above_views");
    const decide = (who: Person, placement: string, approve: boolean, note?: string) => who.client.rpc("review_clicks", { p_placement_id: placement, p_approve: approve, p_note: note });
    expect(await message(decide(good.p, good.placement, true))).toBeDefined();
    expect(await message(decide(staff, bad.placement, false))).toContain("Give a reason");
    await must(decide(staff, good.placement, true));
    await must(decide(staff, bad.placement, false, "These came from one place"));
    expect(await message(decide(staff, bad.placement, true))).toContain("already settled");
    expect(await earnings(good.p)).toEqual([500, 0, 500]);
    expect(await earnings(bad.p)).toEqual([300, 0, 300]);
    expect((await budget(id))[1]).toEqual([2600, 0, 260]);
    await booksAgree();
  });

  it("pays nothing for a rejected or cancelled post, and counts its clicks again if we were wrong", async () => {
    const { opportunity, id } = await clickCampaign();
    const { p, placement, code } = await accepted(opportunity);
    await post(p, placement);
    await clicks(code, 3);
    await review(placement, "rejected");
    expect(await budget(id)).toEqual([[4160, 0, 0], [260, 0, 0]]);
    expect(await earnings(p)).toEqual([0, 0, 0]);
    const { data: dispute } = await must(p.client.rpc("open_dispute", { p_placement_id: placement, p_description: "It was up" }));
    await must(staff.client.rpc("resolve_dispute", { p_dispute_id: dispute!, p_agree: true, p_resolution: "You are right" }));
    expect(await earnings(p)).toEqual([300, 60, 300]);

    const quitter = await accepted(opportunity);
    await clicks(quitter.code, 2);
    await must(quitter.p.client.rpc("cancel_placement", { p_placement_id: quitter.placement }));
    expect((await budget(id))[1]).toEqual([260, 78, 0]);
    await booksAgree();
  });

  it("takes back the post and its clicks together, and not before a report is settled", async () => {
    const { opportunity, id, business } = await clickCampaign();
    const { p, placement, code } = await accepted(opportunity);
    await post(p, placement);
    await clicks(code, 2);
    await review(placement, "approved");
    const { data: dispute } = await must(business.client.rpc("open_dispute", { p_placement_id: placement, p_description: "Not our picture" }));
    await passHours(placement, 200);
    await settle();
    expect((await mine(p, placement)).state).toBe("open");
    await must(staff.client.rpc("resolve_dispute", { p_dispute_id: dispute!, p_agree: false, p_resolution: "It is" }));
    await settle();
    expect(await earnings(p)).toEqual([340, 0, 340]);
    expect((await must(staff.client.rpc("reverse_placement", { p_placement_id: placement, p_reason: "Fake" }))).data).toBe(340);
    expect(await earnings(p)).toEqual([0, 0, 0]);
    expect(await budget(id)).toEqual([[4160, 0, 0], [260, 0, 0]]);
    await booksAgree();
  });
});

describe("when a campaign ends", () => {
  it("keeps the money for clicks until the last post stops earning, then returns it", async () => {
    const { opportunity, id, business } = await clickCampaign({ people: 3 });
    const { p, placement, code } = await accepted(opportunity);
    await must(business.client.rpc("cancel_campaign", { p_campaign_id: id }));
    expect(await balance(business)).toBe(780);
    await post(p, placement);
    await clicks(code, 2);
    await review(placement, "approved");
    await passHours(placement, 24);
    await settle();
    expect(await balance(business)).toBe(780 + 8 * 26);
    await passHours(placement, 72);
    await settle();
    expect(await earnings(p)).toEqual([340, 0, 340]);
    expect(await budget(id)).toEqual([[442, 0, 442], [52, 0, 52]]);
    // A reward taken back after everything was returned goes to the balance as well.
    await must(staff.client.rpc("reverse_placement", { p_placement_id: placement, p_reason: "Fake" }));
    expect(await balance(business)).toBe(1430);
    await booksAgree();
  });

  it("finishes only when posts are paid and no more clicks can come", async () => {
    const { opportunity, id, business } = await clickCampaign({ people: 1 });
    const { p, placement } = await accepted(opportunity);
    await post(p, placement);
    await review(placement, "approved");
    const status = async () => (await one("select campaign_status s from campaigns where id = $1", id)).s;
    expect(await status()).toBe("active");
    await passHours(placement, 24);
    await settle();
    expect(await status()).toBe("completed");
    expect(await balance(business)).toBe(260);
    await booksAgree();
  });
});

describe("changing a running campaign", () => {
  it("adds clicks, raises them, and lowers them only once nobody is waiting for clicks", async () => {
    const { opportunity, id, business } = await clickCampaign({ spare: 1000 });
    const { p, placement, code } = await accepted(opportunity);
    await clicks(code, 2);
    const change = async (people: number, pay: number | undefined, n: number | undefined, expected?: number) => {
      const args = { p_campaign_id: id, p_reward: 300, p_placements: people, p_click_pay: pay, p_clicks: n };
      const { data } = await must(business.client.rpc("preview_running_budget", args).single());
      return business.client.rpc("change_running_budget", { ...args, p_expected_change: expected ?? data!.change });
    };
    expect((await must(business.client.rpc("running_budget", { p_campaign_id: id }).single())).data)
      .toEqual({ taken: 1, posts_used: 390, posts_budget: 3900, clicks_counted: 2, clicks_used: 52, clicks_budget: 260, clicks_running: true });
    await must(change(10, 30, 12)); // the 2 counted keep their price: 52 + 10 × 39
    expect((await budget(id))[1]).toEqual([442, 52, 0]);
    expect(await balance(business)).toBe(818);
    await clicks(code, 1); // agreed at 20
    expect((await mine(p, placement)).amount).toBe(60);
    expect(await message(change(10, 30, 5))).toContain("cannot go down yet");
    expect(await message(change(10, undefined, undefined))).toContain("cannot go down yet");
    expect(await message(change(10, 30, 1))).toContain("already been counted");
    expect(await message(change(10, 30, 20, 1))).toContain("cost has changed");

    await post(p, placement);
    await review(placement, "approved");
    await passHours(placement, 24);
    await must(change(10, undefined, undefined));
    expect((await budget(id))[1]).toEqual([78, 78, 0]);
    expect(await shown(await verifiedPublisher(staff), opportunity)).toMatchObject({ click_pay: null, click_limit: null });
    await must(accept(await verifiedPublisher(staff), opportunity, 0));
    await passHours(placement, 72);
    await settle();
    expect(await earnings(p)).toEqual([360, 0, 360]);
    await booksAgree();
  });
});

describe("carousels", () => {
  it("are posted whole, and need at least two files", async () => {
    const business = await verifiedAdvertiser(staff, 3900);
    const id = await draftCampaign(business);
    const files = [await uploadPixel(business), await uploadPixel(business), await uploadPixel(business)];
    expect(await message(business.client.rpc("save_campaign_content", content(id, files[0], { p_carousel: true })))).toContain("at least 2");
    await must(business.client.rpc("save_campaign_content", content(id, files, { p_carousel: true })));
    await must(business.client.rpc("submit_campaign", { p_campaign_id: id, p_expected_total: 3900 }));
    await must(staff.client.rpc("decide_campaign", { p_campaign_id: id, p_approve: true }));
    const { id: opportunity } = await one("select id from distribution_opportunities where campaign_id = $1", id);
    const p = await verifiedPublisher(staff);
    expect((await shown(p, opportunity)).carousel).toBe(true);
    const { data: placement } = await must(p.client.rpc("accept_opportunity", { p_opportunity_id: opportunity, p_expected_reward: 300 }));
    const { s } = await one("select creative_snapshot s from placements where id = $1", placement);
    expect(s.files.map((f: { path: string }) => f.path)).toEqual(files);
    for (const f of files) expect((await p.client.storage.from("creatives").download(f)).error).toBeNull();

    // Changing how it is posted waits for review, like the files themselves.
    await must(business.client.rpc("save_campaign_content", content(id, files, { p_carousel: false })));
    expect((await one("select content_format f from campaigns where id = $1", id)).f).toBe("carousel");
    const edit = await one("select id, version, changes from campaign_edits where campaign_id = $1", id);
    expect(edit.changes).toEqual({ content_format: "choose_one" });
    await must(staff.client.rpc("decide_campaign_edit", { p_edit_id: edit.id, p_version: edit.version, p_approve: true }));
    expect((await shown(await verifiedPublisher(staff), opportunity)).carousel).toBe(false);
  });
});
