import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { confirmTopUp, createAdvertiser, createPerson, createStaff, must, openCase, pool, type Person } from "../support";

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
const sent = (by: Person, id: string) => by.client.rpc("mark_funding_sent", { p_funding_id: id });
const arrived = (id: string, amount: number, reference = `FT-${randomUUID()}`, note = "") => confirmTopUp(id, amount, { p_bank_reference: reference, p_note: note });
const told = async (p: Person) => (await must(p.client.from("notifications").select("title, body, link_path").order("created_at"))).data!;
const balance = async (a: Advertiser) =>
  Number((await must(a.client.rpc("advertiser_balance", { p_advertiser_id: a.advertiserId }))).data![0].available);
async function funded(amount: number) {
  const a = await verified();
  await must(arrived((await must(start(a, amount))).data!, amount));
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
  it("adds nothing until finance confirms, then adds it once", async () => {
    const a = await verified();
    const id = (await must(start(a, 5000.5))).data!;
    const { data: bank } = await must(a.client.rpc("top_up_bank", { p_funding_id: id }));
    expect(bank).toEqual([{ bank_name: "Test Bank", account_number: "0000000000", account_name: "Private Network Test" }]);
    await must(sent(a, id));
    await must(sent(a, id));
    expect(await balance(a)).toBe(0); // saying so is not paying
    const { rows: [row] } = await pool.query("select provider_reference r from funding_transactions where id = $1", [id]);
    expect(row.r).toMatch(/^PN-[A-HJ-NP-Z2-9]{8}$/);
    const alerts = (await told(finance)).filter((n) => n.link_path === `/admin/topups/${id}`);
    expect(alerts).toHaveLength(1);
    expect(alerts[0].body).toContain(row.r);
    for (const by of [a, staff]) expect(await message(by.client.rpc("confirm_funding", { p_funding_id: id, p_received: 5000.5, p_bank_reference: "FT-MINE" }))).toContain("permission");
    const reference = `FT ${randomUUID()}`;
    const taps = await Promise.all([1, 2, 3].map(() => arrived(id, 5000.5, reference)));
    expect(taps.map((t) => t.error)).toEqual([null, null, null]);
    expect(await message(arrived(id, 5000.5))).toContain("already confirmed");
    expect(await balance(a)).toBe(5000.5);
    const { rows } = await pool.query("select count(*)::int n from ledger_transactions where source_id = $1", [id]);
    expect(rows[0].n).toBe(1);
    // The same line on the bank statement cannot pay for two top-ups.
    const second = (await must(start(a, 5000.5))).data!;
    expect(await message(arrived(second, 5000.5, reference.toLowerCase()))).toContain("already on another");
  });

  it("adds what arrived, not what was asked for", async () => {
    const a = await verified();
    const id = (await must(start(a, 5000))).data!;
    expect(await message(arrived(id, 4950))).toContain("Say why");
    for (const amount of [0, -5, 10.001, NaN]) expect(await message(arrived(id, amount, "FT-BAD-1", "x")), String(amount)).toContain("Enter the amount");
    await must(arrived(id, 4950, undefined, "Their bank took a charge"));
    expect(await balance(a)).toBe(4950);
  });

  it("treats a double tap as one request", async () => {
    const a = await verified();
    const key = randomUUID();
    const results = await Promise.all([start(a, 1000, key), start(a, 1000, key)]);
    expect(results[0].data).toBeTruthy();
    expect(results[0].data).toBe(results[1].data);
    expect(await message(start(a, 2000, key))).toContain("already started");
  });

  it("adds nothing when the money is not found, but accepts it late", async () => {
    const a = await verified();
    const id = (await must(start(a, 700))).data!;
    await must(sent(a, id));
    expect(await message(a.client.rpc("cancel_funding", { p_funding_id: id }))).toContain("our team has to close it");
    expect(await message(finance.client.rpc("reject_funding", { p_funding_id: id, p_reason: " " }))).toContain("Give a reason");
    await must(finance.client.rpc("reject_funding", { p_funding_id: id, p_reason: "Nothing arrived" }));
    expect(await balance(a)).toBe(0);
    expect((await told(a)).at(-1)).toMatchObject({ title: "We could not find your top-up", body: "₦700. Nothing arrived" });
    await must(arrived(id, 700));
    expect(await balance(a)).toBe(700);
  });

  it("lets a business cancel before paying, and limits open requests", async () => {
    const a = await verified();
    const ids = [];
    for (let i = 0; i < 5; i++) ids.push((await must(start(a, 200))).data!);
    expect(await message(start(a, 200))).toContain("5 top-ups open");
    await must(a.client.rpc("cancel_funding", { p_funding_id: ids[0] }));
    expect(await message(sent(a, ids[0]))).toContain("closed");
    await must(start(a, 200));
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
    expect(await message(sent(other, id))).toContain("cannot do this");
    for (const by of [other, finance]) expect(await message(by.client.rpc("top_up_bank", { p_funding_id: id }))).toContain("cannot do this");
    expect(await message(other.client.rpc("advertiser_balance", { p_advertiser_id: a.advertiserId }))).toContain("cannot do this");
    const org = (await a.client.from("organizations").select("id").single()).data!.id;
    await must(staff.client.rpc("set_organization_status", { p_organization_id: org, p_suspend: true, p_reason: "Test" }));
    expect(await message(start(a, 1000))).toContain("suspended");
  });

  it("stops staff confirming money for their own business", async () => {
    const a = await verified();
    const id = (await must(start(a, 1000))).data!;
    await pool.query("insert into user_roles (user_id, role_id) select $1, id from roles where name = 'finance'", [a.id]);
    expect(await message(a.client.rpc("confirm_funding", { p_funding_id: id, p_received: 1000, p_bank_reference: "FT-OWN-1" }))).toContain("your own business");
  });

  it("is closed when payments are off, and never mixes test and real money", async () => {
    const a = await verified();
    const id = (await must(start(a, 1000))).data!;
    const mode = (value: string) => pool.query("update platform_settings set value = to_jsonb($1::text) where key = 'payment_mode'", [value]);
    await expect(mode("live")).rejects.toThrow("holds test money");
    await expect(mode("nonsense")).rejects.toThrow("Unknown payment mode");
    await mode("off");
    try {
      expect(await message(start(a, 1000))).toBe("Payments are not open yet.");
      expect(await message(arrived(id, 1000))).toBe("Payments are not open yet.");
    } finally {
      await mode("sandbox");
    }
    expect(await balance(a)).toBe(0);
  });

  it("lets only an administrator change where businesses pay, and tells everyone who handles money", async () => {
    const admin = await createStaff("administrator");
    const set = (by: Person, number: string) => by.client.rpc("set_receiving_bank", { p_bank: "Test Bank", p_number: number, p_account_name: "Private Network Test" });
    for (const by of [staff, finance, await verified()]) expect(await message(set(by, "1111111111"))).toContain("permission");
    expect(await message(set(admin, "123"))).toContain("10-digit");
    try {
      await must(set(admin, "1111111111"));
      expect((await told(finance)).at(-1)!.body).toContain("1111111111");
    } finally {
      await must(set(admin, "0000000000"));
    }
    expect((await (await verified()).client.from("platform_settings").select("value").eq("key", "receiving_bank")).data).toEqual([]);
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
