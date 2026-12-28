import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import {
  anonymous, createStaff, must, PIXEL, pool, runningCampaign, submittedPlacement, uploadPixel, uploadProof, verifiedAdvertiser, verifiedPublisher, type Person,
} from "../support";

let staff: Person;
beforeAll(async () => { staff = await createStaff("operations"); });
type Result = { error: { message: string } | null };
const message = async (call: Result | PromiseLike<Result>) => (await call).error?.message;
const approve = (id: string) => must(staff.client.rpc("review_placement", { p_placement_id: id, p_decision: "approved", p_note: "" }));
const notes = async (p: Person) => (await must(p.client.from("notifications").select("title").order("created_at"))).data!.map((n) => n.title);

describe("results", () => {
  it("show a business its numbers, with a code and city and nothing else about people", async () => {
    const { opportunity, id, business } = await runningCampaign(staff);
    const [p, q] = [await verifiedPublisher(staff), await verifiedPublisher(staff)];
    const placement = await submittedPlacement(p, opportunity);
    await submittedPlacement(q, opportunity);
    const code = (await pool.query("select tracking_code c from tracking_links where placement_id = $1", [placement])).rows[0].c;
    for (const v of ["a", "b"]) await must(anonymous().rpc("visit_link", { p_code: code, p_visitor: v, p_count: true }));
    await approve(placement);
    const results = async (over: Record<string, string> = {}) => (await must(business.client.rpc("campaign_results", { p_campaign_id: id, ...over }))).data![0];
    expect(await results()).toMatchObject({ accepted: 2, posted: 2, in_review: 1, approved: 1, rejected: 0, clicks: 2, people: 2, spent: 390, held: 390, remaining: 3120 });
    expect(await results({ p_to: "2020-01-01" })).toMatchObject({ accepted: 0, clicks: 0, spent: 0 });
    const { data } = await must(business.client.rpc("campaign_posts", { p_campaign_id: id }));
    expect(data).toHaveLength(2);
    expect(Object.keys(data![0]).sort()).toEqual(["can_resubmit", "city", "clicks", "code", "paid_clicks", "people", "placement_id", "placement_status", "published_at", "reported"]);
    expect(JSON.stringify(data)).not.toMatch(new RegExp(`${p.id}|${p.publisherId}|Ada`));
    // The business cannot go around it.
    for (const table of ["placements", "placement_evidence", "publishers", "tracking_links"] as const) {
      expect((await business.client.from(table).select("*")).data, table).toEqual([]);
    }
    expect((await business.client.from("profiles").select("id")).data).toEqual([{ id: business.id }]);
    const other = await verifiedAdvertiser(staff);
    for (const name of ["campaign_results", "campaign_posts"] as const) {
      for (const by of [other, p]) expect(await message(by.client.rpc(name, { p_campaign_id: id })), name).toContain("could not find");
    }
    expect((await must(business.client.rpc("advertiser_overview", { p_advertiser_id: business.advertiserId }))).data![0])
      .toMatchObject({ campaigns: 1, running: 1, spent: 390, remaining: 3510, approved: 1, clicks: 2 });
    expect(await message(other.client.rpc("advertiser_overview", { p_advertiser_id: business.advertiserId }))).toBeDefined();
  });

  it("show staff the queues, and money only to finance", async () => {
    const finance = await createStaff("finance");
    expect((await must(staff.client.rpc("staff_overview"))).data![0].revenue).toBeNull();
    expect((await must(finance.client.rpc("staff_overview"))).data![0].revenue).not.toBeNull();
    expect(await message((await verifiedPublisher(staff)).client.rpc("staff_overview"))).toContain("permission");
  });

  it("draw the dashboard from the same records as the totals", async () => {
    const finance = await createStaff("finance");
    const activity = async (by: Person, range: string) => (await must(by.client.rpc("staff_activity", { p_range: range }))).data!;
    const before = (await activity(finance, "7d")).at(-1)!;
    const { opportunity } = await runningCampaign(staff);
    const publisher = await verifiedPublisher(staff);
    const placement = await submittedPlacement(publisher, opportunity);
    const code = (await pool.query("select tracking_code c from tracking_links where placement_id = $1", [placement])).rows[0].c;
    await must(anonymous().rpc("visit_link", { p_code: code, p_visitor: "a", p_count: true }));
    await approve(placement);
    // Other tests add to today at the same time, so today can only have grown by at least this much.
    const week = await activity(finance, "7d");
    const today = week.at(-1)!;
    expect(today.signups - before.signups).toBeGreaterThanOrEqual(2);
    for (const key of ["accepted", "approved", "clicks"] as const) expect(today[key] - before[key], key).toBeGreaterThanOrEqual(1);
    expect(Number(today.spend) - Number(before.spend)).toBeGreaterThanOrEqual(390);
    expect(Number(today.revenue) - Number(before.revenue)).toBeGreaterThanOrEqual(90);
    expect(today.starts).toBe(new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date()));
    expect([week.length, (await activity(finance, "30d")).length, (await activity(finance, "12m")).length]).toEqual([7, 30, 12]);

    expect((await activity(staff, "7d")).at(-1)).toMatchObject({ spend: null, revenue: null });
    const states = (await must(staff.client.rpc("staff_campaign_states"))).data!;
    expect(states.find((s) => s.campaign_status === "active")!.campaigns).toBeGreaterThanOrEqual(1);
    expect(states.map((s) => s.campaign_status)).not.toContain("draft");
    expect(await message(finance.client.rpc("staff_activity", { p_range: "forever" }))).toContain("Choose 7 days");
    expect(await message(publisher.client.rpc("staff_activity", { p_range: "7d" }))).toContain("permission");
    expect(await message(publisher.client.rpc("staff_campaign_states"))).toContain("permission");
  });
});

describe("notifications", () => {
  it("tell people about matching campaigns, rewards and payments", async () => {
    const p = await verifiedPublisher(staff);
    const { opportunity, business } = await runningCampaign(staff, 1);
    await approve(await submittedPlacement(p, opportunity));
    const titles = await notes(p);
    for (const t of ["You are verified", "New campaign for you", "You earned ₦300"]) expect(titles).toContain(t);
    const theirs = await notes(business);
    for (const t of ["Your top-up arrived", "Your campaign is nearly full"]) expect(theirs).toContain(t);
    await must(p.client.rpc("mark_notifications_read"));
    expect((await p.client.from("notifications").select("id").is("read_at", null)).data).toEqual([]);
    expect((await business.client.from("notifications").select("id").is("read_at", null)).data!.length).toBeGreaterThan(0);
  });
});

describe("review flags", () => {
  it("point at copied screenshots, impossible views, shared bank accounts and repeated clicks", async () => {
    const [p, q] = [await verifiedPublisher(staff), await verifiedPublisher(staff)];
    const { opportunity } = await runningCampaign(staff);
    const bytes = Buffer.concat([PIXEL, Buffer.from(randomUUID())]);
    const clean = await submittedPlacement(p, opportunity, bytes);
    const flags = async (id: string) => (await must(staff.client.rpc("placement_flags", { p_placement_id: id }))).data;
    expect(await flags(clean)).toEqual([]);
    const copied = await submittedPlacement(q, opportunity, bytes);
    await pool.query("update placement_evidence set metadata = metadata || '{\"reported_views\": 5000}' where placement_id = $1", [copied]);
    await pool.query("insert into tracking_events (tracking_link_id, event_type, anonymous_visitor_id) select id, 'click', 'x' from tracking_links, generate_series(1, 25) where placement_id = $1", [copied]);
    const last4 = String(Math.floor(100000 + Math.random() * 899999));
    for (const who of [p, q]) await must(who.client.rpc("save_payout_account", { p_bank: "Kuda", p_number: `1234${last4}`, p_account_name: "Ada Obi" }));
    expect(await flags(copied)).toEqual(["reused_screenshot", "views_above_audience", "repeated_clicks", "shared_bank_account"]);
    expect(await message(q.client.rpc("placement_flags", { p_placement_id: copied }))).toContain("permission");
  });
});

describe("settings", () => {
  it("change within limits, only by administrators, and never the payment mode", async () => {
    const admin = await createStaff("administrator");
    const change = (by: Person, key: string, value: number) => by.client.rpc("change_setting", { p_key: key, p_value: value });
    expect(await message(change(staff, "withdrawal_minimum", 1))).toContain("permission");
    expect(await message(change(admin, "platform_fee_rate", 1.5))).toContain("0 to 1");
    expect(await message(change(admin, "evidence_minimum_hours_live", 24))).toBeDefined();
    for (const key of ["payment_mode", "terms_version", "nonsense"]) expect(await message(change(admin, key, 1))).toContain("cannot be changed");
    await must(change(admin, "reward_default_image", 350));
    await must(change(admin, "reward_default_image", 300));
    const { rows } = await pool.query("select change_metadata m from audit_logs where action = 'setting.changed' and actor_user_id = $1", [admin.id]);
    expect(rows).toHaveLength(2);
  });
});

describe("old files", () => {
  it("can be deleted only after their keeping time, and only by staff", async () => {
    const { opportunity, id, business } = await runningCampaign(staff);
    const p = await verifiedPublisher(staff);
    const placement = await submittedPlacement(p, opportunity);
    const { data: proof } = await must(staff.client.from("placement_evidence").select("evidence_storage_path").eq("placement_id", placement).single());
    const path = proof!.evidence_storage_path!;
    const remove = (by: Person, bucket = "evidence", file = path) => by.client.storage.from(bucket).remove([file]);
    const exists = async (bucket = "evidence", file = path) => (await pool.query("select 1 from storage.objects where bucket_id = $1 and name = $2", [bucket, file])).rows.length === 1;
    await remove(staff); await remove(p);
    expect(await exists()).toBe(true);

    await approve(placement);
    await must(business.client.rpc("cancel_campaign", { p_campaign_id: id }));
    await remove(staff);
    expect(await exists()).toBe(true);
    // History cannot be rewritten, so the keeping time is shortened for a moment instead.
    await pool.query("update platform_settings set value = '-1' where key = 'evidence_retention_days'");
    try {
      await remove(p); await remove(business);
      expect(await exists()).toBe(true);
      expect((await must(staff.client.rpc("expired_files"))).data!.map((f) => f.name)).toContain(path);
      await remove(staff);
    } finally {
      await pool.query("update platform_settings set value = '90' where key = 'evidence_retention_days'");
    }
    expect(await exists()).toBe(false);
    expect((await must(staff.client.rpc("note_deleted_files"))).data).toBeGreaterThan(0);
    expect((await staff.client.from("placement_evidence").select("file_deleted_at").eq("placement_id", placement).single()).data!.file_deleted_at).not.toBeNull();
  });

  it("include uploads nobody used, after two days", async () => {
    const business = await verifiedAdvertiser(staff);
    const p = await verifiedPublisher(staff);
    const [creative, proof] = [await uploadPixel(business), await uploadProof(p)];
    const names = async () => (await must(staff.client.rpc("expired_files"))).data!.map((f) => f.name);
    expect(await names()).not.toContain(creative);
    await pool.query("update storage.objects set created_at = now() - interval '3 days' where name = any($1)", [[creative, proof]]);
    expect(await names()).toEqual(expect.arrayContaining([creative, proof]));
    await staff.client.storage.from("creatives").remove([creative]);
    await staff.client.storage.from("evidence").remove([proof]);
    expect(await names()).not.toEqual(expect.arrayContaining([creative]));
  });
});
