import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { createStaff, must, pool, runningCampaign, submittedPlacement, verifiedPublisher, type Person } from "../support";

let staff: Person;
let finance: Person;
beforeAll(async () => { [staff, finance] = [await createStaff("operations"), await createStaff("finance")]; });

type Result = { error: { message: string } | null };
const message = async (call: Result | PromiseLike<Result>) => (await call).error?.message;
const bank = (p: Person, over: Record<string, string> = {}) =>
  p.client.rpc("save_payout_account", { p_bank: "GTBank", p_number: "0123456789", p_account_name: "OBI ADA CHIOMA", ...over });
const ask = (p: Person, amount: number, key: string = randomUUID()) => p.client.rpc("request_withdrawal", { p_amount: amount, p_key: key });
const decide = (by: Person, id: string, approve: boolean, reason = "") => by.client.rpc("decide_withdrawal", { p_withdrawal_id: id, p_approve: approve, p_reason: reason });
const finish = (by: Person, id: string, succeed: boolean) => by.client.rpc("finish_sandbox_payout", { p_withdrawal_id: id, p_succeed: succeed });
const available = async (p: Person) => Number((await must(p.client.rpc("publisher_earnings"))).data![0].available);
const system = async (type: string) => Number((await pool.query("select private.account_balance(private.system_account($1, 'NGN')) b", [type])).rows[0].b);
const review = (id: string, decision: "approved" | "rejected") => staff.client.rpc("review_placement", { p_placement_id: id, p_decision: decision, p_note: "Reason" });
const budget = async (id: string) => {
  const r = (await pool.query("select allocated_amount a, reserved_amount r, spent_amount s from campaign_budgets where campaign_id = $1", [id])).rows[0];
  return [Number(r.a), Number(r.r), Number(r.s)];
};
const walletOf = async (b: Person & { advertiserId: string }) =>
  Number((await must(b.client.rpc("advertiser_balance", { p_advertiser_id: b.advertiserId }))).data![0].available);

/** Earned through approved posts, never by writing to the ledger. */
async function earner(posts = 4) {
  const p = await verifiedPublisher(staff);
  for (let i = 0; i < posts; i++) {
    const { opportunity } = await runningCampaign(staff, 1);
    await must(review(await submittedPlacement(p, opportunity), "approved"));
  }
  return p;
}

describe("bank account", () => {
  it("must be in the person's own name, and never stores the full number", async () => {
    const p = await verifiedPublisher(staff);
    expect(await message(bank(p, { p_account_name: "Bola Ade" }))).toContain("your own name");
    expect(await message(bank(p, { p_account_name: "Ada Bello" }))).toContain("your own name");
    expect(await message(bank(p, { p_number: "12345" }))).toContain("10-digit");
    await must(bank(p));
    await must(bank(p, { p_number: "9876543210" }));
    const { data } = await p.client.from("payout_accounts").select("*").order("created_at");
    expect(data!.map((a) => [a.account_last4, a.is_active])).toEqual([["6789", false], ["3210", true]]);
    expect(JSON.stringify(data)).not.toContain("9876543210");
    expect((await (await verifiedPublisher(staff)).client.from("payout_accounts").select("*")).data).toEqual([]);
  });
});

describe("withdrawing", () => {
  it("checks the bank account, the minimum and the balance", async () => {
    const p = await earner();
    expect(await message(ask(p, 1000))).toContain("Add your bank account");
    await must(bank(p));
    for (const amount of [999, 0, -5000, 1000.001, NaN]) expect(await message(ask(p, amount)), String(amount)).toBeDefined();
    expect(await message(ask(p, 1201))).toContain("not enough money");
    expect(await available(p)).toBe(1200);
  });

  it("holds the money once, however many taps or requests", async () => {
    const p = await earner();
    await must(bank(p));
    const key = randomUUID();
    const taps = await Promise.all([ask(p, 1000, key), ask(p, 1000, key), ask(p, 1000, key), ask(p, 1000), ask(p, 1000)]);
    expect(new Set(taps.filter((t) => !t.error).map((t) => t.data)).size).toBe(1);
    expect(await available(p)).toBe(200);
  });

  it("pays once and charges the fee to the platform", async () => {
    const p = await earner();
    await must(bank(p));
    const { data: id } = await must(ask(p, 1100));
    const [clearing, fees] = [await system("payment_clearing"), await system("provider_fees")];
    expect(await message(finish(finance, id!, true))).toContain("Approve");
    await must(decide(finance, id!, true));
    expect(await message(p.client.rpc("cancel_withdrawal", { p_withdrawal_id: id! }))).toContain("already being paid");
    await Promise.all([finish(finance, id!, true), finish(finance, id!, true)]);
    expect(await available(p)).toBe(100);
    expect(await system("payment_clearing")).toBe(clearing - 1110);
    expect(await system("provider_fees")).toBe(fees + 10);
    expect(await message(finish(finance, id!, false))).toBeDefined();
    expect(await available(p)).toBe(100);
  });

  it("restores the exact balance when a payout fails, is rejected or is cancelled", async () => {
    const p = await earner();
    await must(bank(p));
    const next = async () => (await must(ask(p, 1050.25))).data!;
    const failed = await next();
    await must(decide(finance, failed, true));
    await Promise.all([finish(finance, failed, false), finish(finance, failed, false)]);
    expect(await available(p)).toBe(1200);
    const rejected = await next();
    expect(await message(decide(finance, rejected, false))).toContain("Give a reason");
    await must(decide(finance, rejected, false, "Wrong account"));
    expect(await available(p)).toBe(1200);
    const cancelled = await next();
    await must(p.client.rpc("cancel_withdrawal", { p_withdrawal_id: cancelled }));
    await must(p.client.rpc("cancel_withdrawal", { p_withdrawal_id: cancelled }));
    expect(await available(p)).toBe(1200);
    expect(await message(decide(finance, cancelled, true))).toContain("not waiting");
  });

  it("only finance decides, and never on their own money", async () => {
    const p = await earner();
    await must(bank(p));
    const { data: id } = await must(ask(p, 1000));
    for (const by of [p, staff]) expect(await message(decide(by, id!, true))).toBeDefined();
    await pool.query("insert into user_roles (user_id, role_id) select $1, id from roles where name = 'finance'", [p.id]);
    expect(await message(decide(p, id!, true))).toContain("your own");
  });
});

describe("disputes and reversals", () => {
  it("pays a publisher whose rejection was wrong, once", async () => {
    const { opportunity, id: campaign } = await runningCampaign(staff);
    const p = await verifiedPublisher(staff);
    const placement = await submittedPlacement(p, opportunity);
    const dispute = () => p.client.rpc("open_dispute", { p_placement_id: placement, p_description: "It was up all day" });
    expect(await message(dispute())).toContain("no decision");
    await must(review(placement, "rejected"));
    const { data: id } = await must(dispute());
    expect(await message(dispute())).toContain("already asked");
    const settle = (by: Person) => by.client.rpc("resolve_dispute", { p_dispute_id: id!, p_agree: true, p_resolution: "You were right" });
    expect(await message(settle(p))).toBeDefined();
    const results = await Promise.all([settle(staff), settle(staff)]);
    expect(results.filter((r) => !r.error)).toHaveLength(1);
    expect(await available(p)).toBe(300);
    expect(await budget(campaign)).toEqual([3900, 0, 390]);
  });

  it("does not overspend a finished campaign to settle a dispute", async () => {
    const { opportunity, id: campaign, business } = await runningCampaign(staff);
    const p = await verifiedPublisher(staff);
    const placement = await submittedPlacement(p, opportunity);
    await must(review(placement, "rejected"));
    await must(business.client.rpc("cancel_campaign", { p_campaign_id: campaign }));
    const { data: id } = await must(p.client.rpc("open_dispute", { p_placement_id: placement, p_description: "Unfair" }));
    const settle = (agree: boolean) => staff.client.rpc("resolve_dispute", { p_dispute_id: id!, p_agree: agree, p_resolution: "Checked" });
    expect(await message(settle(true))).toContain("no money left");
    await must(settle(false));
    expect(await available(p)).toBe(0);
  });

  it("returns the money to a business whose report was right", async () => {
    const { opportunity, id: campaign, business } = await runningCampaign(staff);
    const p = await verifiedPublisher(staff);
    const placement = await submittedPlacement(p, opportunity);
    await must(review(placement, "approved"));
    const revenue = await system("platform_revenue");
    const { data: id } = await must(business.client.rpc("open_dispute", { p_placement_id: placement, p_description: "The link was missing" }));
    await must(staff.client.rpc("resolve_dispute", { p_dispute_id: id!, p_agree: true, p_resolution: "The link was missing" }));
    expect(await available(p)).toBe(0);
    expect(await system("platform_revenue")).toBe(revenue - 90);
    expect(await budget(campaign)).toEqual([3900, 0, 0]);
    // It cannot be paid again through another route.
    const { data: second } = await must(p.client.rpc("open_dispute", { p_placement_id: placement, p_description: "No" }));
    expect(await message(staff.client.rpc("resolve_dispute", { p_dispute_id: second!, p_agree: true, p_resolution: "x" }))).toContain("already paid");
  });

  it("never takes a wallet below zero, and returns the rest to a finished campaign's owner", async () => {
    const p = await earner(3);
    const { opportunity, id: campaign, business } = await runningCampaign(staff, 1);
    const placement = await submittedPlacement(p, opportunity);
    await must(review(placement, "approved"));
    await must(bank(p));
    await must(ask(p, 1100)); // 100 left
    await must(business.client.rpc("cancel_campaign", { p_campaign_id: campaign }));
    const undo = () => staff.client.rpc("reverse_placement", { p_placement_id: placement, p_reason: "Edited screenshot" });
    const results = await Promise.all([undo(), undo()]);
    expect(results.filter((r) => !r.error).map((r) => Number(r.data))).toEqual([100]);
    expect(await available(p)).toBe(0);
    expect(await walletOf(business)).toBe(190);
  });
});

describe("finance", () => {
  it("records a refund once and only up to the wallet", async () => {
    const { business, id } = await runningCampaign(staff);
    await must(business.client.rpc("cancel_campaign", { p_campaign_id: id }));
    const key = randomUUID();
    const refund = (by: Person, amount: number, k = key) => by.client.rpc("record_refund", { p_advertiser_id: business.advertiserId, p_amount: amount, p_reference: "FT123", p_key: k });
    expect(await message(refund(business, 100))).toBeDefined();
    expect(await message(refund(finance, 3901, randomUUID()))).toContain("not enough money");
    await must(refund(finance, 3000)); await must(refund(finance, 3000));
    expect(await walletOf(business)).toBe(900);
  });

  it("agrees with every working record, and explains differences with the bank", async () => {
    const { data } = await must(finance.client.rpc("finance_checks"));
    for (const check of data!) expect(Number(check.actual), check.name).toBe(Number(check.expected));
    expect(data).toHaveLength(4);
    const clearing = await system("payment_clearing");
    const record = (balance: number, note = "") => finance.client.rpc("record_reconciliation", { p_statement_balance: balance, p_note: note });
    await must(record(clearing));
    expect(await message(record(clearing - 5))).toContain("Explain the difference");
    await must(record(clearing - 5, "Bank charge"));
    expect(await message(staff.client.rpc("finance_checks"))).toBeDefined();
  });
});
