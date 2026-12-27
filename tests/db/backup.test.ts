import { createHash, randomBytes } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { anonymous, createStaff, must, pool, verifiedAdvertiser } from "../support";

const key = randomBytes(32).toString("hex");
type Copy = { taken_at: string; tables: Record<string, Record<string, unknown>[]> };

beforeAll(async () => {
  await pool.query("insert into private.backup_key (key_hash) values ($1) on conflict (only_one) do update set key_hash = excluded.key_hash",
    [createHash("sha256").update(key).digest()]);
});
afterAll(async () => {
  await pool.query("delete from private.backup_key");
  await pool.query("delete from private.backup_runs");
  await pool.query("delete from private.backup_key_window");
  await pool.end();
});

describe("the daily backup", () => {
  it("refuses everyone without the key, staff included", async () => {
    const admin = await createStaff("administrator");
    for (const client of [anonymous(), admin.client]) {
      for (const wrong of ["", "short", randomBytes(32).toString("hex")]) {
        expect((await client.rpc("export_records", { p_key: wrong })).error?.code).toBe("42501");
        expect((await client.rpc("backup_saved", { p_key: wrong, p_rows: 1 })).error?.code).toBe("42501");
      }
    }
  });

  it("takes a new key once, and only while the window is open", async () => {
    const register = async (p_key: string) => (await must(anonymous().rpc("register_backup_key", { p_key }))).data;
    const other = randomBytes(32).toString("hex");
    expect(await register(other)).toBe(false);
    await pool.query("insert into private.backup_key_window (open_until) values (now() - interval '1 minute')");
    expect(await register(other)).toBe(false);
    await pool.query("update private.backup_key_window set open_until = now() + interval '1 hour'");
    expect(await register("too short")).toBe(false);
    expect(await register(key)).toBe(true);
    expect(await register(other)).toBe(false);
    expect((await anonymous().rpc("export_records", { p_key: other })).error?.code).toBe("42501");
  });

  it("copies every record that matters, in a ledger that adds up", async () => {
    const business = await verifiedAdvertiser(await createStaff("operations"), 5000);
    const copy = (await must(anonymous().rpc("export_records", { p_key: key }))).data as unknown as Copy;
    const { rows } = await pool.query("select tablename from pg_tables where schemaname = 'public'");
    const left = rows.map((r) => `public.${r.tablename}`).filter((name) => !(name in copy.tables));
    expect(left.sort()).toEqual(["public.notifications", "public.outbox_events", "public.tracking_events"]);
    expect(copy.tables["private.payout_account_numbers"]).toBeDefined();
    expect(copy.tables["auth.users"].some((u) => u.email === business.email)).toBe(true);
    expect(Object.keys(copy.tables["auth.users"][0]).sort()).toEqual(["created_at", "email", "id"]);
    const kobo = copy.tables["public.ledger_entries"].reduce(
      (sum, e) => sum + (e.entry_side === "debit" ? 1 : -1) * Math.round(Number(e.amount) * 100), 0);
    expect(kobo).toBe(0);
  });

  it("tells finance when a backup is late", async () => {
    const finance = await createStaff("finance");
    expect((await must(finance.client.rpc("backup_status"))).data).toEqual([{ saved_at: null, late: true }]);
    await must(anonymous().rpc("backup_saved", { p_key: key, p_rows: 10 }));
    expect((await must(finance.client.rpc("backup_status"))).data![0].late).toBe(false);
    await pool.query("update private.backup_runs set saved_at = now() - interval '2 days'");
    expect((await must(finance.client.rpc("backup_status"))).data![0].late).toBe(true);
    expect((await (await createStaff("operations")).client.rpc("backup_status")).error).not.toBeNull();
  });
});
