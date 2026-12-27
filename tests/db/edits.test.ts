import { beforeAll, describe, expect, it } from "vitest";
import {
  completePublisher, content, createStaff, lagosDate, must, pool, runningCampaign, submittedPlacement, uploadClip, uploadPixel, verifiedAdvertiser, verifiedPublisher,
  type Person,
} from "../support";

let staff: Person;
let finance: Person;
beforeAll(async () => { [staff, finance] = [await createStaff("operations"), await createStaff("finance")]; });

type Running = Awaited<ReturnType<typeof runningCampaign>>;
type Business = Running["business"];
type Result = { error: { message: string } | null };
const message = async (call: Result | PromiseLike<Result>) => (await call).error?.message;
const one = async (sql: string, ...values: unknown[]) => (await pool.query(sql, values)).rows[0];
const money = async (a: Business) => {
  const { data } = await must(a.client.rpc("advertiser_balance", { p_advertiser_id: a.advertiserId }));
  return [Number(data![0].available), Number(data![0].reserved)];
};
const preview = async (a: Business, id: string, reward: number, people: number) =>
  (await must(a.client.rpc("preview_running_budget", { p_campaign_id: id, p_reward: reward, p_placements: people }))).data![0];
const change = (a: Business, id: string, reward: number, people: number, expected: number) =>
  a.client.rpc("change_running_budget", { p_campaign_id: id, p_reward: reward, p_placements: people, p_expected_change: expected });
const details = (c: Running, over: Record<string, unknown> = {}) => c.business.client.rpc("save_campaign_details", {
  p_advertiser_id: c.business.advertiserId, p_campaign_id: c.id, p_name: "December jollof", p_product: "Party jollof",
  p_description: "Trays for parties", p_objective: "sales", p_start_date: lagosDate(), p_end_date: lagosDate(7), ...over,
});
const pending = (id: string) => one("select * from campaign_edits where campaign_id = $1 and edit_status = 'pending'", id);
const decide = (by: Person, edit: { id: string; version: number }, approve: boolean, reason = "") =>
  by.client.rpc("decide_campaign_edit", { p_edit_id: edit.id, p_version: edit.version, p_approve: approve, p_reason: reason });
const feed = async (p: Person, opportunity: string) => (await must(p.client.rpc("publisher_opportunity", { p_opportunity_id: opportunity }))).data![0];
const ledgerAgrees = async () => {
  const { data } = await must(finance.client.rpc("finance_checks"));
  const row = data!.find((r) => r.name === "campaign_reserve")!;
  expect(Number(row.actual)).toBe(Number(row.expected));
};

describe("the budget of a running campaign", () => {
  it("takes only the difference, keeps accepted rewards, and gives money back", async () => {
    const c = await runningCampaign(staff); // 10 people at 300 + 90
    const { business, id, opportunity } = c;
    const [first, second] = [await verifiedPublisher(staff), await verifiedPublisher(staff)];
    const placement = await submittedPlacement(first, opportunity);
    // Nine places are open, each 130 dearer.
    expect(await preview(business, id, 400, 10)).toMatchObject({ taken: 1, fee: 120, change: 1170 });
    expect(await message(change(business, id, 400, 10, 1170))).toContain("balance is too low");
    expect(await money(business)).toEqual([0, 3900]);
    expect(await message(change(business, id, 200, 10, -1))).toContain("cost has changed");

    // Cheaper and smaller: 390 for the accepted one, 4 more at 260.
    await must(change(business, id, 200, 5, -2470));
    expect(await money(business)).toEqual([2470, 1430]);
    await must(change(business, id, 200, 5, -2470)); // a second tap
    expect(await money(business)).toEqual([2470, 1430]);
    // And up again, twice, which must be separate movements.
    await must(change(business, id, 200, 6, 260));
    await must(change(business, id, 200, 7, 260));
    expect(await money(business)).toEqual([1950, 1950]);
    await ledgerAgrees();

    expect((await feed(second, opportunity)).reward).toBe(200);
    expect(await message(second.client.rpc("accept_opportunity", { p_opportunity_id: opportunity, p_expected_reward: 300 }))).toContain("reward has changed");
    await must(second.client.rpc("accept_opportunity", { p_opportunity_id: opportunity, p_expected_reward: 200 }));
    await must(staff.client.rpc("review_placement", { p_placement_id: placement, p_decision: "approved", p_note: "" }));
    expect((await must(first.client.rpc("publisher_earnings"))).data![0]).toMatchObject({ available: 300 });
    expect(await message(change(business, id, 200, 1, -1300))).toContain("already accepted");
    await must(business.client.rpc("cancel_campaign", { p_campaign_id: id }));
    expect(await money(business)).toEqual([3250, 260]);
    await ledgerAgrees();
  });

  it("counts a post sent back for a new screenshot, and not a cancelled one", async () => {
    const { business, id, opportunity } = await runningCampaign(staff);
    const [p, q] = [await verifiedPublisher(staff), await verifiedPublisher(staff)];
    const placement = await submittedPlacement(p, opportunity);
    await must(staff.client.rpc("review_placement", { p_placement_id: placement, p_decision: "revision_requested", p_note: "Blurry" }));
    const other = (await must(q.client.rpc("accept_opportunity", { p_opportunity_id: opportunity, p_expected_reward: 300 }))).data!;
    expect((await preview(business, id, 300, 10))).toMatchObject({ taken: 2, change: 0 });
    await must(q.client.rpc("cancel_placement", { p_placement_id: other }));
    expect((await preview(business, id, 300, 10))).toMatchObject({ taken: 1, change: 0 });
  });

  it("opens a full campaign again, and finishes one cut down to what is already paid", async () => {
    const c = await runningCampaign(staff, 3);
    await must(change(c.business, c.id, 300, 1, -780));
    const only = await submittedPlacement(await verifiedPublisher(staff), c.opportunity);
    expect((await one("select opportunity_status s from distribution_opportunities where id = $1", c.opportunity)).s).toBe("filled");
    await must(change(c.business, c.id, 300, 3, 780));
    expect((await one("select opportunity_status s from distribution_opportunities where id = $1", c.opportunity)).s).toBe("open");
    await must(staff.client.rpc("review_placement", { p_placement_id: only, p_decision: "approved", p_note: "" }));
    expect((await one("select campaign_status s from campaigns where id = $1", c.id)).s).toBe("active");
    await must(change(c.business, c.id, 300, 1, -780));
    expect((await one("select campaign_status s from campaigns where id = $1", c.id)).s).toBe("completed");
    expect(await money(c.business)).toEqual([780, 0]);
    await ledgerAgrees();
  });

  it("charges once when two changes race, and refuses other people", async () => {
    const { business, id } = await runningCampaign(staff, 3);
    await must(change(business, id, 300, 1, -780));
    const results = await Promise.all([change(business, id, 300, 2, 390), change(business, id, 300, 2, 390), change(business, id, 300, 3, 780)]);
    expect(results.filter((r) => !r.error).length).toBeGreaterThanOrEqual(1);
    const [available, reserved] = await money(business);
    expect(available + reserved).toBe(1170);
    expect([780, 1170]).toContain(reserved);
    const other = await verifiedAdvertiser(staff);
    for (const by of [other, await completePublisher("p")]) {
      expect(await message(by.client.rpc("preview_running_budget", { p_campaign_id: id, p_reward: 300, p_placements: 3 }))).toBeDefined();
      expect(await message(change(by as Business, id, 300, 3, 0))).toBeDefined();
      expect(await message(by.client.rpc("withdraw_campaign_edit", { p_campaign_id: id }))).toBeDefined();
    }
    await ledgerAgrees();
  });
});

describe("the rest of a running campaign", () => {
  it("changes dates, goal and audience at once", async () => {
    const c = await runningCampaign(staff);
    await must(details(c, { p_end_date: lagosDate(20), p_objective: "visits" }));
    expect((await one("select end_date::text d from campaigns where id = $1", c.id)).d).toBe(lagosDate(20));
    expect(await pending(c.id)).toBeUndefined();
    expect(await message(details(c, { p_start_date: lagosDate(2) }))).toContain("start date cannot change");
    expect(await message(details(c, { p_start_date: lagosDate(-3), p_end_date: lagosDate(-1) }))).toBeDefined();
    expect(await message(details(c, { p_description: "" }))).toContain("every part");
    const p = await verifiedPublisher(staff);
    expect((await feed(p, c.opportunity)).fits).toBe(true);
    await must(c.business.client.rpc("save_campaign_audience", { p_campaign_id: c.id, p_segments: [{ type: "location", value: "Kano" }] }));
    expect((await feed(p, c.opportunity)).fits).toBe(false);
  });

  it("keeps the approved words, link and file until staff approve new ones", async () => {
    const c = await runningCampaign(staff);
    const [before, after] = [await verifiedPublisher(staff), await verifiedPublisher(staff)];
    const accepted = (await must(before.client.rpc("accept_opportunity", { p_opportunity_id: c.opportunity, p_expected_reward: 300 }))).data!;
    const oldPath = (await feed(after, c.opportunity)).storage_path;
    const path = await uploadPixel(c.business);
    await must(c.business.client.rpc("save_campaign_content", content(c.id, path, { p_caption: "New words", p_destination_url: "https://example.com/new", p_instructions: "" })));
    await must(details(c, { p_name: "January jollof" }));
    const edit = await pending(c.id);
    expect(Object.keys(edit.changes).sort()).toEqual(["caption", "creative_asset_ids", "destination_url", "instructions", "name"]);
    expect(edit.version).toBe(2);
    expect(await feed(after, c.opportunity)).toMatchObject({ caption: "Hot jollof, delivered.", name: "December jollof", destination_url: "https://example.com/jollof", storage_path: oldPath });
    expect((await after.client.storage.from("creatives").download(path)).error).not.toBeNull();

    expect(await message(decide(staff, { id: edit.id, version: 1 }, true))).toContain("changed this since");
    expect(await message(decide(c.business, edit, true))).toContain("permission");
    expect(await message(decide(staff, edit, false))).toContain("Give a reason");
    await must(decide(staff, edit, true));
    expect(await message(decide(staff, edit, true))).toContain("not waiting");
    const now = await feed(after, c.opportunity);
    expect(now).toMatchObject({ caption: "New words", name: "January jollof", destination_url: "https://example.com/new", storage_path: path, instructions: null });
    expect((await after.client.storage.from("creatives").download(path)).error).toBeNull();

    // Someone who accepted earlier keeps what they agreed to.
    const kept = await one("select p.creative_snapshot s, l.destination_url u from placements p join tracking_links l on l.placement_id = p.id where p.id = $1", accepted);
    expect(kept.s.caption).toBe("Hot jollof, delivered.");
    expect(kept.u).toBe("https://example.com/jollof");
    expect((await before.client.storage.from("creatives").download(oldPath!)).error).toBeNull();
    await must(after.client.rpc("accept_opportunity", { p_opportunity_id: c.opportunity, p_expected_reward: 300 }));
  });

  it("lets each person choose one of several files, and keeps their choice", async () => {
    const c = await runningCampaign(staff);
    const [first, second, late] = [await verifiedPublisher(staff), await verifiedPublisher(staff), await verifiedPublisher(staff)];
    type File = { id: string; type: string; path: string };
    const files = async () => (await feed(first, c.opportunity)).files as File[];
    const old = (await files())[0];
    const [video, image] = [await uploadClip(c.business), await uploadPixel(c.business)];
    const save = (list: string[]) => must(c.business.client.rpc("save_campaign_content", content(c.id, list)));
    await save([old.path]);
    expect(await pending(c.id)).toBeUndefined(); // the same files are not a change
    await save([video, old.path, image]);
    expect(await files()).toEqual([old]);
    await must(decide(staff, await pending(c.id), true));
    const now = await files();
    expect(now.map((f) => [f.type, f.path])).toEqual([["video", video], ["image", old.path], ["image", image]]);
    expect((await first.client.storage.from("creatives").download(image)).error).toBeNull();

    const accept = (p: Person, file?: string) => p.client.rpc("accept_opportunity", { p_opportunity_id: c.opportunity, p_expected_reward: 300, p_creative_asset_id: file });
    expect(await message(accept(first))).toContain("Choose the image or video");
    const post = (await must(accept(first, now[2].id))).data!;
    const kept = await one("select creative_asset_id a, creative_snapshot s from placements where id = $1", post);
    expect([kept.a, kept.s.storage_path, kept.s.asset_type]).toEqual([now[2].id, image, "image"]);

    // Taken out again: gone for new people, kept by the person who chose it.
    await save([video, old.path]);
    await must(decide(staff, await pending(c.id), true));
    expect(await message(accept(second, now[2].id))).toContain("Choose the image or video");
    await must(accept(second, now[0].id));
    expect((await first.client.storage.from("creatives").download(image)).error).toBeNull();
    // Back to one file, there is nothing to choose.
    await save([image]);
    await must(decide(staff, await pending(c.id), true));
    await must(accept(late));
  });

  it("leaves the campaign alone when changes are rejected, taken back or undone", async () => {
    const c = await runningCampaign(staff);
    await must(details(c, { p_name: "Bad name" }));
    await must(decide(staff, await pending(c.id), false, "Not allowed"));
    expect((await one("select name from campaigns where id = $1", c.id)).name).toBe("December jollof");
    await must(details(c, { p_name: "Other name" }));
    await must(details(c));
    expect(await pending(c.id)).toBeUndefined();
    await must(details(c, { p_name: "Third name" }));
    await must(c.business.client.rpc("withdraw_campaign_edit", { p_campaign_id: c.id }));
    expect(await pending(c.id)).toBeUndefined();
    await must(details(c, { p_name: "Fourth name" }));
    await must(c.business.client.rpc("cancel_campaign", { p_campaign_id: c.id }));
    expect(await pending(c.id)).toBeUndefined();
    expect(await message(details(c))).toContain("no longer be edited");
  });

  it("does not let staff approve changes to their own business", async () => {
    const c = await runningCampaign(staff);
    await must(details(c, { p_name: "My own shop" }));
    await pool.query("insert into user_roles (user_id, role_id) select $1, id from roles where name = 'operations'", [c.business.id]);
    expect(await message(decide(c.business, await pending(c.id), true))).toContain("your own campaign");
  });
});
