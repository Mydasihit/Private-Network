// Runs once a day on Netlify and saves the records to Netlify's private storage, away from the database.
// A scheduled function has no public address. See docs/decisions/0011.
import { getStore } from "@netlify/blobs";
import type { Config } from "@netlify/functions";

const KEEP_DAYS = 35;

async function call(name: string, body: object) {
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
  const response = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: { apikey: key, "content-type": "application/json" },
    body: JSON.stringify({ p_key: process.env.BACKUP_KEY, ...body }),
  });
  // Never log the response: it can hold records.
  if (!response.ok) throw new Error(`Backup step ${name} failed with status ${response.status}`);
  return response;
}

export default async function backup() {
  // Does nothing unless an operator has just opened the window for a new key.
  await call("register_backup_key", {});
  const copy = await (await call("export_records", {})).text();
  const { tables } = JSON.parse(copy) as { tables: Record<string, unknown[]> };
  const rows = Object.values(tables).reduce((sum, list) => sum + list.length, 0);

  const store = getStore({ name: "backups", consistency: "strong" });
  const name = `${new Date().toISOString().slice(0, 10)}.json`;
  await store.set(name, copy);
  if ((await store.get(name, { type: "text" })) !== copy) throw new Error("The saved backup does not match");
  await call("backup_saved", { p_rows: rows });

  const oldest = `${new Date(Date.now() - KEEP_DAYS * 86_400_000).toISOString().slice(0, 10)}.json`;
  for (const { key } of (await store.list()).blobs) if (key < oldest) await store.delete(key);
}

export const config: Config = { schedule: "17 1 * * *" };
