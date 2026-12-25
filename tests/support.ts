import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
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
