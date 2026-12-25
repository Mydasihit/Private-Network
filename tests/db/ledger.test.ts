import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createAdvertiser, createPerson, createStaff, must, openCase, pool, type Person } from "../support";

type Advertiser = Person & { advertiserId: string };
let staff: Person;
let finance: Person;

beforeAll(async () => {
  staff = await createStaff("operations");
  finance = await createStaff("finance");
});
afterAll(() => pool.end());

const message = async (call: PromiseLike<{ error: { message: string } | null }>) => (await call).error?.message;

async function verified(): Promise<Advertiser> {
  const person = await createAdvertiser("adv");
  await must(staff.client.rpc("decide_verification", { p_case_id: await openCase({ advertiser: person.advertiserId }), p_approve: true }));
  return person;
}
const start = (a: Advertiser, amount: number, key: string = randomUUID(), by: Person = a) =>
  by.client.rpc("start_funding", { p_advertiser_id: a.advertiserId, p_amount: amount, p_key: key });
const finish = (by: Person, id: string, succeed = true) =>
  by.client.rpc("finish_sandbox_payment", { p_funding_id: id, p_succeed: succeed });
const balance = async (a: Advertiser) =>
  Number((await must(a.client.rpc("advertiser_balance", { p_advertiser_id: a.advertiserId }))).data![0].available);
async function funded(amount: number) {
  const a = await verified();
  await must(finish(a, (await must(start(a, amount))).data!));
  return a;
}
const walletAccount = async (a: Advertiser) =>
  (await pool.query("select f.id from financial_accounts f join wallets w on w.id = f.wallet_id where w.advertiser_id = $1", [a.advertiserId])).rows[0].id;
const system = async (type: string) =>
  (await pool.query("select id from financial_accounts where account_code = $1", [`${type}:NGN`])).rows[0].id;
const post = (key: string, entries: unknown, source = randomUUID()) =>
  pool.query("select private.post_transaction($1, 'test', 'Test', 'test', $2, $3) id", [key, source, JSON.stringify(entries)]);
const move = (from: string, to: string, amount: number) => [
  { account: from, side: "debit", amount }, { account: to, side: "credit", amount },
];

describe("funding", () => {
  it("credits a wallet once when the payment succeeds", async () => {
    const a = await verified();
    const id = (await must(start(a, 5000.5))).data!;
    expect(await balance(a)).toBe(0); // asking is not paying
    await Promise.all([finish(a, id), finish(a, id), finish(a, id)]);
    expect(await balance(a)).toBe(5000.5);
    const { rows } = await pool.query("select count(*)::int n from ledger_transactions where source_id = $1", [id]);
    expect(rows[0].n).toBe(1);
  });

  it("treats a double tap as one request", async () => {
    const a = await verified();
    const key = randomUUID();
    const results = await Promise.all([start(a, 1000, key), start(a, 1000, key)]);
    expect(results[0].data).toBe(results[1].data);
    expect(await message(start(a, 2000, key))).toContain("already started");
  });

  it("moves nothing when a payment fails, but accepts a late success", async () => {
    const a = await verified();
    const id = (await must(start(a, 700))).data!;
    await must(finish(a, id, false));
    await must(finish(a, id, true)); // the sandbox cannot revive it
    expect(await balance(a)).toBe(0);
    const { rows } = await pool.query("select provider_reference r from funding_transactions where id = $1", [id]);
    await expect(pool.query("select private.settle_funding('sandbox', $1, 7000, 'NGN')", [rows[0].r])).rejects.toThrow("does not match");
    await pool.query("select private.settle_funding('sandbox', $1, 700, 'NGN')", [rows[0].r]);
    await pool.query("select private.settle_funding('sandbox', $1, 700, 'NGN')", [rows[0].r]);
    expect(await balance(a)).toBe(700);
  });

  it.each([0, -500, 99, 10_000_001, 100.001])("refuses an amount of %s", async (amount) => {
    expect(await message(start(await verified(), amount))).toContain("Enter an amount from ₦100 to ₦10,000,000");
  });

  it("refuses NaN", async () => {
    const a = await verified();
    expect(await message(start(a, "NaN" as unknown as number))).toContain("Enter an amount");
  });

  it("needs a verified, active business and one of its managers", async () => {
    expect(await message(start(await createAdvertiser("new"), 1000))).toContain("verify your business");
    const [a, other] = [await verified(), await verified()];
    expect(await message(start(a, 1000, randomUUID(), other))).toContain("cannot do this");
    const id = (await must(start(a, 1000))).data!;
    expect(await message(finish(other, id))).toContain("cannot do this");
    expect(await message(other.client.rpc("advertiser_balance", { p_advertiser_id: a.advertiserId }))).toContain("cannot do this");
    const org = (await a.client.from("organizations").select("id").single()).data!.id;
    await must(staff.client.rpc("set_organization_status", { p_organization_id: org, p_suspend: true, p_reason: "Test" }));
    expect(await message(start(a, 1000))).toContain("suspended");
  });

  it("is closed unless the sandbox is switched on", async () => {
    const a = await verified();
    const id = (await must(start(a, 1000))).data!;
    const mode = (value: string) => pool.query("update platform_settings set value = to_jsonb($1::text) where key = 'payment_mode'", [value]);
    await mode("off");
    try {
      expect(await message(start(a, 1000))).toBe("Payments are not open yet.");
      expect(await message(finish(a, id))).toBe("Test payments are switched off.");
    } finally {
      await mode("sandbox");
    }
    expect(await balance(a)).toBe(0);
  });
});

describe("ledger", () => {
  it("refuses an unbalanced transaction, even one written straight to the tables", async () => {
    const [clearing, revenue] = [await system("payment_clearing"), await system("platform_revenue")];
    await expect(post(randomUUID(), [
      { account: clearing, side: "debit", amount: 100 }, { account: revenue, side: "credit", amount: 90 },
    ])).rejects.toThrow("does not balance");
    await expect(post(randomUUID(), [{ account: clearing, side: "debit", amount: 100 }])).rejects.toThrow("does not balance");
    await expect(post(randomUUID(), [])).rejects.toThrow("does not balance");
    await expect(pool.query(
      "insert into ledger_transactions (transaction_reference, transaction_type, idempotency_key) values ($1, 'x', $1)", [randomUUID()],
    )).rejects.toThrow("does not balance");
  });

  it("refuses unknown accounts and amounts of zero or less", async () => {
    const [clearing, revenue] = [await system("payment_clearing"), await system("platform_revenue")];
    await expect(post(randomUUID(), move(randomUUID(), revenue, 10))).rejects.toThrow();
    await expect(post(randomUUID(), move(clearing, revenue, 0))).rejects.toThrow();
    await expect(post(randomUUID(), move(clearing, revenue, -5))).rejects.toThrow();
  });

  it("does nothing the second time a key is used, and refuses to reuse it for something else", async () => {
    const a = await funded(1000);
    const [wallet, revenue] = [await walletAccount(a), await system("platform_revenue")];
    const [key, source] = [randomUUID(), randomUUID()];
    const first = await post(key, move(wallet, revenue, 100), source);
    const second = await post(key, move(wallet, revenue, 100), source);
    expect(second.rows[0].id).toBe(first.rows[0].id);
    expect(await balance(a)).toBe(900);
    await expect(post(key, move(wallet, revenue, 100))).rejects.toThrow("already used");
  });

  it("never lets a wallet go below zero, even with ten spends at once", async () => {
    const a = await funded(1000);
    const [wallet, revenue] = [await walletAccount(a), await system("platform_revenue")];
    const results = await Promise.allSettled(Array.from({ length: 10 }, () => post(randomUUID(), move(wallet, revenue, 300))));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(3);
    expect(await balance(a)).toBe(100);
  });

  it("cannot be edited, deleted or emptied", async () => {
    await funded(100);
    for (const sql of [
      "update ledger_entries set amount = amount + 1", "delete from ledger_entries",
      "update ledger_transactions set description = 'x'", "delete from ledger_transactions",
      "truncate ledger_entries", "truncate ledger_transactions cascade",
    ]) await expect(pool.query(sql), sql).rejects.toThrow("cannot be changed");
  });

  it("adds up: money held equals money owed plus money earned", async () => {
    const { data } = await must(finance.client.rpc("finance_overview"));
    const total = Object.fromEntries(data!.map((r) => [r.account_type, Math.round(Number(r.balance) * 100)]));
    expect(total.payment_clearing + total.provider_fees).toBe(
      total.advertiser_wallet + (total.publisher_wallet ?? 0) + (total.campaign_reserve ?? 0) + total.payout_reserve + total.platform_revenue);
  });
});

describe("who sees money", () => {
  it("shows a business only its own wallet and funding, and nobody else the ledger", async () => {
    const [a, b] = [await funded(1000), await funded(2000)];
    expect((await a.client.from("wallets").select("advertiser_id")).data).toEqual([{ advertiser_id: a.advertiserId }]);
    expect((await b.client.from("funding_transactions").select("amount")).data).toEqual([{ amount: 2000 }]);
    expect((await a.client.from("ledger_entries").select("id")).data).toEqual([]);
    expect(await message(a.client.rpc("finance_overview"))).toContain("permission");
    expect(await message((await createPerson("x")).client.rpc("finance_overview"))).toContain("permission");
    expect(await message(staff.client.rpc("finance_overview"))).toContain("permission");
    expect((await finance.client.from("ledger_entries").select("id").limit(1)).data).toHaveLength(1);
  });
});
