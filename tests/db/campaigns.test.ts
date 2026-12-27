import { beforeAll, describe, expect, it } from "vitest";
import {
  content, createPerson, createStaff, draftCampaign, lagosDate, must, PIXEL, pool, uploadPixel, verifiedAdvertiser,
  type Advertiser, type Person,
} from "../support";

let staff: Person;
beforeAll(async () => { staff = await createStaff("operations"); });

const message = async (call: PromiseLike<{ error: { message: string } | null }>) => (await call).error?.message;
const submit = (a: Advertiser, id: string, total = 3900) => a.client.rpc("submit_campaign", { p_campaign_id: id, p_expected_total: total });
const decide = (by: Person, id: string, approve: boolean, reason = "") =>
  by.client.rpc("decide_campaign", { p_campaign_id: id, p_approve: approve, p_reason: reason });
const pause = (by: Person, id: string, on: boolean, reason = "") =>
  by.client.rpc("set_campaign_paused", { p_campaign_id: id, p_pause: on, p_reason: reason });
const cancel = (a: Advertiser, id: string) => a.client.rpc("cancel_campaign", { p_campaign_id: id });
const status = async (id: string) => (await pool.query("select campaign_status s from campaigns where id = $1", [id])).rows[0].s;
const money = async (a: Advertiser) => {
  const { data } = await must(a.client.rpc("advertiser_balance", { p_advertiser_id: a.advertiserId }));
  return [Number(data![0].available), Number(data![0].reserved)];
};
async function running(wallet = 5000) {
  const a = await verifiedAdvertiser(staff, wallet);
  const id = await draftCampaign(a);
  await must(submit(a, id));
  await must(decide(staff, id, true));
  return { a, id };
}

describe("drafting", () => {
  it("shows what is missing and what it will cost", async () => {
    const a = await verifiedAdvertiser(staff);
    const { data: id } = await must(a.client.rpc("save_campaign_details", {
      p_advertiser_id: a.advertiserId, p_campaign_id: null as unknown as string, p_name: "New one", p_product: "", p_description: "",
      p_objective: "visits", p_start_date: null as unknown as string, p_end_date: null as unknown as string,
    }));
    const summary = async (campaign: string) => (await must(a.client.rpc("campaign_summary", { p_campaign_id: campaign }))).data![0];
    expect((await summary(id!)).missing).toEqual(["details", "dates", "audience", "content", "budget"]);
    expect(await message(submit(a, id!))).toContain("Finish every section");
    expect(await summary(await draftCampaign(a))).toMatchObject({ reward: 300, fee: 90, placements: 10, total: 3900, missing: [] });
  });

  it("checks content, link and rights", async () => {
    const a = await verifiedAdvertiser(staff);
    const id = await draftCampaign(a);
    const save = (over: Record<string, unknown>) => message(a.client.rpc("save_campaign_content", content(id, null, over)));
    expect(await save({ p_destination_url: "javascript:alert(1)" })).toContain("https://");
    expect(await save({ p_destination_url: "http://example.com" })).toContain("https://");
    expect(await save({ p_rights_confirmed: false })).toContain("right to use");
    expect(await save({ p_files: [`${a.advertiserId}/missing.png`] })).toContain("did not upload");
    expect(await save({ p_caption: "New words" })).toBeUndefined(); // the file stays
    expect(await save({ p_files: [] })).toContain("Add an image");
  });

  it("holds up to five files, in the order given", async () => {
    const a = await verifiedAdvertiser(staff);
    const id = await draftCampaign(a);
    const paths = await Promise.all(Array.from({ length: 6 }, () => uploadPixel(a)));
    const save = (files: string[]) => a.client.rpc("save_campaign_content", content(id, files));
    const files = async () => (await pool.query(
      "select s.storage_path p, k.is_primary from campaign_creatives k join creative_assets s on s.id = k.creative_asset_id where k.campaign_id = $1 order by k.position", [id])).rows;
    expect(await message(save(paths))).toContain("5 images and videos");
    await must(save([paths[2], paths[0], paths[2], paths[1]])); // naming one twice adds it once
    expect(await files()).toEqual([{ p: paths[2], is_primary: true }, { p: paths[0], is_primary: false }, { p: paths[1], is_primary: false }]);
    await must(save([paths[1], paths[2]]));
    expect(await files()).toEqual([{ p: paths[1], is_primary: true }, { p: paths[2], is_primary: false }]);
    const { rows } = await pool.query("select count(*)::int n from creative_assets where storage_path = any($1)", [paths]);
    expect(rows[0].n).toBe(3); // files already saved are used again, not recorded twice
  });

  it("keeps every reward rule version", async () => {
    const a = await verifiedAdvertiser(staff);
    const id = await draftCampaign(a);
    await must(a.client.rpc("save_campaign_budget", { p_campaign_id: id, p_reward: 400, p_placements: 5 }));
    await must(a.client.rpc("save_campaign_budget", { p_campaign_id: id, p_reward: 400, p_placements: 6 }));
    const { data } = await a.client.from("campaign_reward_rules").select("rule_version, reward_amount").eq("campaign_id", id).order("rule_version");
    expect(data).toEqual([{ rule_version: 1, reward_amount: 300 }, { rule_version: 2, reward_amount: 400 }]);
  });
});

describe("content files", () => {
  it("stay inside the business that uploaded them", async () => {
    const [a, b] = [await verifiedAdvertiser(staff), await verifiedAdvertiser(staff)];
    const path = await uploadPixel(a);
    const files = (p: Person) => p.client.storage.from("creatives");
    expect((await files(b).upload(`${a.advertiserId}/x.png`, PIXEL, { contentType: "image/png" })).error).not.toBeNull();
    expect((await files(b).download(path)).error).not.toBeNull();
    expect((await files(await createPerson("x")).createSignedUrl(path, 60)).error).not.toBeNull();
    expect((await files(staff).download(path)).error).toBeNull();
    // Another business cannot borrow the file by naming its path.
    expect(await message(b.client.rpc("save_campaign_content", content(await draftCampaign(b), path)))).toContain("did not upload");
  });

  it("must be an image or an MP4", async () => {
    const a = await verifiedAdvertiser(staff);
    const upload = await a.client.storage.from("creatives").upload(`${a.advertiserId}/x.html`, Buffer.from("<script>"), { contentType: "text/html" });
    expect(upload.error).not.toBeNull();
  });

  it("cannot be swapped after upload", async () => {
    const a = await verifiedAdvertiser(staff);
    const path = await uploadPixel(a);
    expect((await a.client.storage.from("creatives").upload(path, PIXEL, { contentType: "image/png", upsert: true })).error).not.toBeNull();
    await a.client.storage.from("creatives").remove([path]);
    expect((await a.client.storage.from("creatives").download(path)).error).toBeNull();
  });
});

describe("sending for review", () => {
  it("sets the full cost aside once, even on repeated taps", async () => {
    const a = await verifiedAdvertiser(staff, 5000);
    const id = await draftCampaign(a);
    await Promise.all([must(submit(a, id)), must(submit(a, id)), must(submit(a, id))]);
    expect(await money(a)).toEqual([1100, 3900]);
    expect(await status(id)).toBe("pending_review");
    expect(await message(a.client.rpc("save_campaign_budget", { p_campaign_id: id, p_reward: 1, p_placements: 1 }))).toContain("reviewing this campaign");
  });

  it("refuses when the balance is short, and changes nothing", async () => {
    const a = await verifiedAdvertiser(staff, 3899);
    const id = await draftCampaign(a);
    expect(await message(submit(a, id))).toContain("balance is too low");
    expect(await money(a)).toEqual([3899, 0]);
    expect(await status(id)).toBe("draft");
  });

  it("pays for only one of two campaigns when there is money for one", async () => {
    const a = await verifiedAdvertiser(staff, 5000);
    const ids = [await draftCampaign(a), await draftCampaign(a)];
    const results = await Promise.all(ids.map((id) => submit(a, id)));
    expect(results.filter((r) => !r.error)).toHaveLength(1);
    expect(await money(a)).toEqual([1100, 3900]);
  });

  it("refuses a total the person did not see, and a start date in the past", async () => {
    const a = await verifiedAdvertiser(staff, 5000);
    expect(await message(submit(a, await draftCampaign(a), 3000))).toContain("cost has changed");
    expect(await message(submit(a, await draftCampaign(a, { start: -1 })))).toContain("start date has passed");
  });
});

describe("review", () => {
  it("starts a campaign today, or schedules a later one", async () => {
    const a = await verifiedAdvertiser(staff, 10_000);
    const [now, later] = [await draftCampaign(a), await draftCampaign(a, { start: 2 })];
    for (const id of [now, later]) { await must(submit(a, id)); await must(decide(staff, id, true)); }
    expect(await status(now)).toBe("active");
    expect(await status(later)).toBe("scheduled");
    const { data } = await a.client.from("campaign_status_history").select("new_status").eq("campaign_id", now).order("changed_at");
    expect(data!.map((r) => r.new_status).sort()).toEqual(["active", "approved", "draft", "pending_review"]);
  });

  it("starts a scheduled campaign at once when its start date moves to today", async () => {
    const a = await verifiedAdvertiser(staff, 5000);
    const id = await draftCampaign(a, { start: 2 });
    await must(submit(a, id)); await must(decide(staff, id, true));
    const move = (day: number) => a.client.rpc("save_campaign_details", {
      p_advertiser_id: a.advertiserId, p_campaign_id: id, p_name: "December jollof", p_product: "Party jollof",
      p_description: "Trays for parties", p_objective: "sales", p_start_date: lagosDate(day), p_end_date: lagosDate(7),
    });
    const feed = async () => (await pool.query("select opportunity_status from distribution_opportunities where campaign_id = $1", [id])).rows;
    await must(move(1));
    expect([await status(id), await feed()]).toEqual(["scheduled", []]);
    await must(move(0));
    await must(move(0)); // a second tap
    expect([await status(id), await feed()]).toEqual(["active", [{ opportunity_status: "open" }]]);
  });

  it("returns the money on rejection, and the campaign can be fixed and sent again", async () => {
    const a = await verifiedAdvertiser(staff, 5000);
    const id = await draftCampaign(a);
    await must(submit(a, id));
    expect(await message(decide(staff, id, false))).toContain("Give a reason");
    await must(decide(staff, id, false, "Blurry image"));
    expect(await money(a)).toEqual([5000, 0]);
    await must(a.client.rpc("save_campaign_budget", { p_campaign_id: id, p_reward: 200, p_placements: 10 }));
    await must(submit(a, id, 2600));
    expect(await money(a)).toEqual([2400, 2600]);
    await must(decide(staff, id, false, "Still blurry"));
    expect(await money(a)).toEqual([5000, 0]);
  });

  it("takes one decision, only from reviewers", async () => {
    const a = await verifiedAdvertiser(staff, 5000);
    const id = await draftCampaign(a);
    await must(submit(a, id));
    for (const by of [a, await createStaff("finance"), await createPerson("x")]) {
      expect(await message(decide(by, id, true))).toContain("do not have permission");
    }
    const results = await Promise.all([decide(staff, id, true), decide(staff, id, false, "No")]);
    expect(results.filter((r) => r.error)).toHaveLength(1);
  });
});

describe("running campaigns", () => {
  it("can be paused by the business, but not restarted over our team", async () => {
    const { a, id } = await running();
    await must(pause(a, id, true));
    await must(pause(a, id, false));
    expect(await message(pause(staff, id, true))).toContain("Give a reason");
    await must(pause(staff, id, true, "Complaint"));
    expect(await message(pause(a, id, false))).toContain("Our team paused");
    await must(pause(staff, id, false, "Resolved"));
    expect(await status(id)).toBe("active");
  });

  it("return unused money on cancellation, once", async () => {
    const { a, id } = await running();
    const results = await Promise.all([cancel(a, id), cancel(a, id)]);
    expect(results.map((r) => Number(r.data)).sort()).toEqual([0, 3900]);
    expect(await money(a)).toEqual([5000, 0]);
    expect(await message(submit(a, id))).toContain("already been sent");
  });

  it("keep money for placements already accepted", async () => {
    const { a, id } = await running();
    // Two accepted placements. Accepting itself is built in phase 4.
    await pool.query("update campaign_budgets set reserved_amount = 780 where campaign_id = $1", [id]);
    expect(Number((await must(cancel(a, id))).data)).toBe(3120);
    expect(await money(a)).toEqual([4220, 780]);
  });

  it("start on the first day and finish after the last, returning unused money", async () => {
    const a = await verifiedAdvertiser(staff, 10_000);
    const [starts, ends] = [await draftCampaign(a, { start: 1 }), await draftCampaign(a)];
    for (const id of [starts, ends]) { await must(submit(a, id)); await must(decide(staff, id, true)); }
    await pool.query("update campaigns set start_date = $2 where id = $1", [starts, lagosDate(0)]);
    await pool.query("update campaigns set start_date = $2, end_date = $2 where id = $1", [ends, lagosDate(-1)]);
    await pool.query("select private.advance_campaigns()");
    await pool.query("select private.advance_campaigns()");
    expect(await status(starts)).toBe("active");
    expect(await status(ends)).toBe("completed");
    expect(await money(a)).toEqual([6100, 3900]);
  });
});

describe("who sees campaigns", () => {
  it("only the business, staff and assigned managers", async () => {
    const { a, id } = await running();
    const sees = async (p: Person) => (await p.client.from("campaigns").select("id").eq("id", id)).data!.length;
    const [other, manager] = [await verifiedAdvertiser(staff), await createStaff("campaign_manager")];
    expect([await sees(a), await sees(staff), await sees(other), await sees(manager)]).toEqual([1, 1, 0, 0]);
    await pool.query("insert into campaign_assignments (campaign_id, user_id) values ($1, $2)", [id, manager.id]);
    expect(await sees(manager)).toBe(1);
    expect(await message(cancel(other, id))).toContain("cannot do this");
    expect(await message(other.client.rpc("campaign_summary", { p_campaign_id: id }))).toContain("cannot see");
    expect((await a.client.from("campaigns").update({ max_placements: 1 }).eq("id", id)).error?.code).toBe("42501");
  });
});
