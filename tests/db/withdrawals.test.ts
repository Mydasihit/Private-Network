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
const paid = (by: Person, id: string, reference = `FT-${randomUUID()}`, fee = 10) => by.client.rpc("record_payout", { p_withdrawal_id: id, p_reference: reference, p_fee: fee });
const failed = (by: Person, id: string, reason = "The bank refused it") => by.client.rpc("fail_payout", { p_withdrawal_id: id, p_reason: reason });
const checksAgree = async () => {
  for (const c of (await must(finance.client.rpc("finance_checks"))).data!) expect(Number(c.actual), c.name).toBe(Number(c.expected));
};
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
  it("must be in the person's own name, and never shows the full number to a browser", async () => {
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
    expect(await message(ask(p, 1201))).toContain("do not have that much");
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

  it("alerts finance, shows the account to whoever pays it, and records the payment once", async () => {
    const p = await earner();
    await must(bank(p));
    const { data: id } = await must(ask(p, 1100));
    const alerts = (await must(finance.client.from("notifications").select("title").eq("link_path", `/admin/withdrawals/${id}`))).data!;
    expect(alerts.map((n) => n.title)).toEqual(["Withdrawal to pay: ₦1,100"]);
    const look = (by: Person) => by.client.rpc("payout_details", { p_withdrawal_id: id! });
    expect(await message(look(finance))).toContain("Start the payment first");
    const [clearing, fees] = [await system("payment_clearing"), await system("provider_fees")];
    expect(await message(paid(finance, id!))).toContain("not being paid");
    // Two people cannot both take it on.
    const takes = await Promise.all([decide(finance, id!, true), decide(finance, id!, true)]);
    expect(takes.filter((t) => !t.error)).toHaveLength(1);
    expect((await must(look(finance))).data).toEqual([{ bank_name: "GTBank", account_name: "OBI ADA CHIOMA", account_number: "0123456789" }]);
    for (const by of [p, staff]) expect(await message(look(by))).toContain("permission");
    expect(await message(p.client.rpc("cancel_withdrawal", { p_withdrawal_id: id! }))).toContain("already being paid");
    expect(await message(paid(finance, id!, " "))).toContain("reference");
    const reference = `FT${randomUUID()}`;
    await Promise.all([paid(finance, id!, reference), paid(finance, id!, reference)]);
    expect(await available(p)).toBe(100);
    expect((await must(p.client.rpc("publisher_earnings"))).data![0]).toMatchObject({ available: 100, lifetime: 1200, requested: 0, paid_out: 1100 });
    expect(await system("payment_clearing")).toBe(clearing - 1110);
    expect(await system("provider_fees")).toBe(fees + 10);
    // The publisher sees the payment and its reference.
    const { data: mine } = await must(p.client.from("withdrawal_requests").select("withdrawal_status, payout_reference").eq("id", id!));
    expect(mine).toEqual([{ withdrawal_status: "paid", payout_reference: reference.toUpperCase() }]);
    expect(await message(paid(finance, id!))).toContain("not being paid");
    expect(await message(look(finance))).toContain("Start the payment first");
    await checksAgree();
  });

  it("does not take one bank reference for two withdrawals", async () => {
    const p = await earner(8);
    await must(bank(p));
    const ids = [(await must(ask(p, 1000))).data!, (await must(ask(p, 1000))).data!];
    for (const id of ids) await must(decide(finance, id, true));
    await must(paid(finance, ids[0], "FT-SAME-" + ids[0]));
    expect(await message(paid(finance, ids[1], "ft-same-" + ids[0]))).toContain("already on another");
  });

  it("restores the exact amount when a payout fails, bounces, is rejected or is cancelled", async () => {
    const p = await earner();
    await must(bank(p));
    const next = async () => (await must(ask(p, 1050.25))).data!;
    const refused = await next();
    await must(decide(finance, refused, true));
    expect(await message(failed(finance, refused, ""))).toContain("Give a reason");
    await Promise.all([failed(finance, refused), failed(finance, refused)]);
    expect(await available(p)).toBe(1200);
    const bounced = await next();
    await must(decide(finance, bounced, true));
    await must(paid(finance, bounced, undefined, 0));
    const clearing = await system("payment_clearing");
    await Promise.all([failed(finance, bounced, "Sent back"), failed(finance, bounced, "Sent back")]);
    expect(await available(p)).toBe(1200);
    expect(await system("payment_clearing")).toBe(clearing + 1050.25);
    const rejected = await next();
    expect(await message(decide(finance, rejected, false))).toContain("Give a reason");
    await must(decide(finance, rejected, false, "Wrong account"));
    expect(await available(p)).toBe(1200);
    const cancelled = await next();
    await must(p.client.rpc("cancel_withdrawal", { p_withdrawal_id: cancelled }));
    await must(p.client.rpc("cancel_withdrawal", { p_withdrawal_id: cancelled }));
    expect(await available(p)).toBe(1200);
    expect(await message(decide(finance, cancelled, true))).toContain("not waiting");
    await checksAgree();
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
    // One place, now paid, so the campaign has used its budget and stopped by itself.
    expect((await pool.query("select campaign_status s from campaigns where id = $1", [campaign])).rows[0].s).toBe("completed");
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
