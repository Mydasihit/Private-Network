import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import pg from "pg";
import type { Database } from "../src/lib/database.types";

export type Client = SupabaseClient<Database>;
export type Person = { id: string; email: string; client: Client };

const status = JSON.parse(
  execFileSync("npx", ["supabase", "status", "-o", "json"], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  }),
) as Record<string, string>;

export const API_URL = status.API_URL;
export const PUBLISHABLE_KEY = status.PUBLISHABLE_KEY;
export const MAIL_URL = status.MAILPIT_URL;

// These tests create and suspend accounts, so they must never reach a real project.
if (!/^http:\/\/(127\.0\.0\.1|localhost):/.test(API_URL)) {
  throw new Error("Tests only run against a local Supabase.");
}

const options = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(API_URL, status.SECRET_KEY, options);
export const pool = new pg.Pool({ connectionString: status.DB_URL, max: 4, allowExitOnIdle: true });

export const PASSWORD = "correct horse 42";
export const uniqueEmail = (label: string) => `${label}-${randomUUID().slice(0, 8)}@example.com`;
export const uniquePhone = () => `+23480${Math.floor(10_000_000 + Math.random() * 89_999_999)}`;

export const anonymous = (): Client => createClient<Database>(API_URL, PUBLISHABLE_KEY, options);

export async function createPerson(label: string): Promise<Person> {
  const email = uniqueEmail(label);
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password: PASSWORD,
    email_confirm: true,
    user_metadata: { full_name: `${label} Test` },
  });
  if (error) throw error;
  const client = anonymous();
  const signIn = await client.auth.signInWithPassword({ email, password: PASSWORD });
  if (signIn.error) throw signIn.error;
  return { id: data.user.id, email, client };
}

/** Gives a staff role straight from the database, as the first administrator is set up. */
export async function createStaff(role: string): Promise<Person> {
  const person = await createPerson(role);
  await giveRole(person.id, role);
  return person;
}

export async function giveRole(userId: string, role: string) {
  await pool.query(
    "insert into public.user_roles (user_id, role_id) select $1, id from public.roles where name = $2",
    [userId, role],
  );
}

export const details = (overrides: Record<string, unknown> = {}) => ({
  p_full_name: "Ada Obi",
  p_phone: uniquePhone(),
  p_date_of_birth: "1998-04-12",
  p_gender: "",
  p_state: "Lagos",
  p_city: "Yaba",
  p_area: "",
  p_occupation: "Teacher",
  p_employment_status: "employed",
  p_industry: "Education",
  p_institution: "",
  p_interests: ["fashion", "food"],
  p_languages: ["English", "Yoruba"],
  ...overrides,
});

export const consent = { p_terms_version: "draft-1", p_privacy_version: "draft-1" };

export async function must<T extends { error: { message: string } | null }>(call: PromiseLike<T>): Promise<T> {
  const result = await call;
  if (result.error) throw new Error(result.error.message);
  return result;
}

export async function completePublisher(label: string, overrides: Record<string, unknown> = {}) {
  const person = await createPerson(label);
  const { data } = await must(person.client.rpc("start_publisher", consent));
  await must(person.client.rpc("save_publisher_details", details(overrides)));
  await must(person.client.rpc("save_social_account", { p_platform: "whatsapp", p_username: "08031234567" }));
  await must(
    person.client.rpc("save_audience", {
      p_estimated_size: 300,
      p_typical_status_views: 120,
      p_segments: [{ type: "location", value: "Lagos" }],
    }),
  );
  return { ...person, publisherId: data as string };
}

export const business = (overrides: Record<string, unknown> = {}) => ({
  p_business_name: "Mama Tee Foods",
  p_industry: "Food",
  p_state: "Lagos",
  p_city: "Ikeja",
  p_website: "https://example.com",
  p_registration_number: "RC12345",
  ...overrides,
});

export async function createAdvertiser(label: string) {
  const person = await createPerson(label);
  const { data } = await must(person.client.rpc("create_advertiser", { ...business(), ...consent }));
  return { ...person, advertiserId: data as string };
}

export async function openCase(where: { user?: string; advertiser?: string }): Promise<string> {
  const { rows } = await pool.query(
    `select c.id from public.verification_cases c
     left join public.advertisers a on a.organization_id = c.organization_id
     where c.case_status = 'open' and (c.user_id = $1 or a.id = $2)`,
    [where.user ?? null, where.advertiser ?? null],
  );
  return rows[0]?.id;
}

let teller: Promise<Person> | undefined;
/** Someone who handles money, made once for each test file. */
export const cashier = () => (teller ??= createStaff("finance"));

/** What a person in finance does after seeing the transfer in the bank. */
export const confirmTopUp = async (id: string, received: number, over: Record<string, unknown> = {}) =>
  (await cashier()).client.rpc("confirm_funding", { p_funding_id: id, p_received: received, p_bank_reference: `FT-${randomUUID()}`, ...over });

export type Advertiser = Person & { advertiserId: string };

export async function verifiedAdvertiser(staff: Person, wallet = 0): Promise<Advertiser> {
  const person = await createAdvertiser("adv");
  await must(
    staff.client.rpc("decide_verification", { p_case_id: await openCase({ advertiser: person.advertiserId }), p_approve: true }),
  );
  if (wallet) {
    const { data } = await must(
      person.client.rpc("start_funding", { p_advertiser_id: person.advertiserId, p_amount: wallet, p_key: randomUUID() }),
    );
    await must(confirmTopUp(data!, wallet));
  }
  return person;
}

/** Today in Lagos, moved by a number of days. */
export const lagosDate = (days = 0) => new Date(Date.now() + 3_600_000 + days * 86_400_000).toISOString().slice(0, 10);

// The smallest valid PNG: one pixel.
export const PIXEL = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");

export const uploadPixel = async (a: Advertiser) => {
  const path = `${a.advertiserId}/${randomUUID()}.png`;
  await must(a.client.storage.from("creatives").upload(path, PIXEL, { contentType: "image/png" }));
  return path;
};

export const uploadClip = async (a: Advertiser) => {
  const path = `${a.advertiserId}/${randomUUID()}.mp4`;
  await must(a.client.storage.from("creatives").upload(path, readFileSync("tests/files/clip.mp4"), { contentType: "video/mp4" }));
  return path;
};

/** A complete draft: 10 placements at 300 naira plus a 30% fee, so 3,900 in all. */
export async function draftCampaign(a: Advertiser, dates: { start?: number; end?: number } = {}) {
  const { data } = await must(
    a.client.rpc("save_campaign_details", {
      p_advertiser_id: a.advertiserId, p_campaign_id: null as unknown as string, p_name: "December jollof",
      p_product: "Party jollof", p_description: "Trays for parties", p_objective: "sales",
      p_start_date: lagosDate(dates.start ?? 0), p_end_date: lagosDate(dates.end ?? 7),
    }),
  );
  const id = data!;
  await must(a.client.rpc("save_campaign_audience", { p_campaign_id: id, p_segments: [{ type: "location", value: "Lagos" }] }));
  await must(a.client.rpc("save_campaign_content", content(id, await uploadPixel(a))));
  await must(a.client.rpc("save_campaign_budget", { p_campaign_id: id, p_reward: 300, p_placements: 10 }));
  return id;
}

export const content = (id: string, path: string | string[] | null, overrides: Record<string, unknown> = {}) => ({
  p_campaign_id: id, p_files: (path && [path].flat()) as string[], p_caption: "Hot jollof, delivered.", p_call_to_action: "Order now",
  p_destination_url: "https://example.com/jollof", p_instructions: "Post before noon", p_rights_confirmed: true, ...overrides,
});

export type Publisher = Awaited<ReturnType<typeof completePublisher>>;

export async function verifiedPublisher(staff: Person, overrides: Record<string, unknown> = {}): Promise<Publisher> {
  const person = await completePublisher("pub", overrides);
  await must(person.client.rpc("submit_publisher_for_verification"));
  await must(staff.client.rpc("decide_verification", { p_case_id: await openCase({ user: person.id }), p_approve: true }));
  return person;
}

/** A running campaign with 10 places at 300 naira, unless told otherwise. */
export async function runningCampaign(staff: Person, placements = 10, video = false) {
  const business = await verifiedAdvertiser(staff, 390 * placements);
  const id = await draftCampaign(business);
  if (video) await must(business.client.rpc("save_campaign_content", content(id, await uploadClip(business))));
  await must(business.client.rpc("save_campaign_budget", { p_campaign_id: id, p_reward: 300, p_placements: placements }));
  await must(business.client.rpc("submit_campaign", { p_campaign_id: id, p_expected_total: 390 * placements }));
  await must(staff.client.rpc("decide_campaign", { p_campaign_id: id, p_approve: true, p_reason: "" }));
  const { rows } = await pool.query("select id from distribution_opportunities where campaign_id = $1", [id]);
  return { business, id, opportunity: rows[0].id as string };
}

/** Pretends hours have passed for one placement. */
export const passHours = (placement: string, hours: number) =>
  pool.query(
    `update placements set published_at = published_at - make_interval(hours => $2),
       evidence_due_at = evidence_due_at - make_interval(hours => $2) where id = $1`, [placement, hours]);

export async function uploadProof(p: Publisher, bytes: Buffer = Buffer.concat([PIXEL, Buffer.from(randomUUID())])) {
  const path = `${p.publisherId}/${randomUUID()}.png`;
  await must(p.client.storage.from("evidence").upload(path, bytes, { contentType: "image/png" }));
  return path;
}

/** Accepted, posted and with proof sent. */
export async function submittedPlacement(p: Publisher, opportunity: string, bytes?: Buffer) {
  const { data } = await must(p.client.rpc("accept_opportunity", { p_opportunity_id: opportunity, p_expected_reward: 300 }));
  await must(p.client.rpc("mark_posted", { p_placement_id: data! }));
  await passHours(data!, 13);
  await must(p.client.rpc("submit_evidence", { p_placement_id: data!, p_storage_path: await uploadProof(p, bytes), p_views: 80 }));
  return data!;
}
