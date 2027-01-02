import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  anonymous, completePublisher, createAdvertiser, createPerson, createStaff, must, pool, type Client, type Person,
} from "../support";

type Row = Record<string, unknown>;
// Table names come from the catalogue, so the typed client is bypassed here.
const read = async (client: Client, table: string) =>
  (await client.from(table as never).select("*").limit(1000)) as { data: Row[] | null; error: { code: string } | null };

let tables: string[];
let publisher: Person & { publisherId: string };
let advertiser: Person & { advertiserId: string };
let stranger: Person;

beforeAll(async () => {
  const { rows } = await pool.query("select tablename from pg_tables where schemaname = 'public' order by 1");
  tables = rows.map((r) => r.tablename);
  publisher = await completePublisher("publisher");
  advertiser = await createAdvertiser("advertiser");
  stranger = await createPerson("stranger");
});
afterAll(() => pool.end());

describe("private data", () => {
  it("has row level security on every table", async () => {
    const { rows } = await pool.query(
      "select tablename from pg_tables where schemaname = 'public' and not rowsecurity",
    );
    expect(rows).toEqual([]);
    expect(tables.length).toBeGreaterThan(50);
  });

  it("shows a signed-out visitor nothing in any table", async () => {
    for (const table of tables) {
      const { data, error } = await read(anonymous(), table);
      expect(error?.code, `${table} returned ${data?.length} rows`).toBe("42501");
    }
  });

  it("shows a signed-in stranger only their own rows and public settings", async () => {
    for (const table of tables) {
      const { data } = await read(stranger.client, table);
      const visible = data ?? [];
      if (table === "profiles") expect(visible.map((r) => r.id)).toEqual([stranger.id]);
      else if (table === "platform_settings") expect(visible.every((r) => r.is_public)).toBe(true);
      else if (table === "roles") expect(visible.length).toBe(8);
      else expect(visible, table).toEqual([]);
    }
  });

  it("keeps publishers and advertisers apart", async () => {
    for (const table of ["publishers", "publisher_biodata", "social_accounts", "audience_profiles", "audience_segments"]) {
      expect((await read(publisher.client, table)).data, table).toHaveLength(1);
      expect((await read(advertiser.client, table)).data, table).toEqual([]);
    }
    for (const table of ["organizations", "organization_members", "advertisers"]) {
      expect((await read(advertiser.client, table)).data, table).toHaveLength(1);
      expect((await read(publisher.client, table)).data, table).toEqual([]);
    }
  });

  it("refuses every direct write from the browser", async () => {
    const { rows } = await pool.query(`
      select t.tablename, r.role, p.priv from pg_tables t
      cross join (values ('anon'), ('authenticated')) r(role)
      cross join (values ('INSERT'), ('UPDATE'), ('DELETE'), ('TRUNCATE')) p(priv)
      where t.schemaname = 'public'
        and has_table_privilege(r.role, format('public.%I', t.tablename), p.priv)`);
    expect(rows).toEqual([]);

    const update = await publisher.client.from("profiles").update({ account_status: "active" }).eq("id", publisher.id);
    expect(update.error?.code).toBe("42501");
    const verify = await publisher.client.from("publishers").update({ verification_status: "verified" }).eq("id", publisher.publisherId);
    expect(verify.error?.code).toBe("42501");
  });

  it("only exposes the functions the app needs", async () => {
    const { rows } = await pool.query(`
      select p.proname, r.role from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      cross join (values ('anon'), ('authenticated')) r(role)
      where n.nspname in ('public', 'private') and has_function_privilege(r.role, p.oid, 'EXECUTE')`);
    // Only opening a shared link works without an account. The backup and email calls refuse anyone without the job key, and stop_emails needs the token from an email.
    expect(rows.filter((r) => r.role === "anon").map((r) => r.proname).sort()).toEqual(["backup_saved", "claim_emails", "export_records", "finish_emails", "register_backup_key", "stop_emails", "visit_link"]);
    expect(rows.filter((r) => r.role === "authenticated").map((r) => r.proname).sort()).toEqual([
      "accept_opportunity",
      "add_top_up",
      "advertiser_balance",
      "advertiser_overview",
      "backup_status",
      "campaign_candidates",
      "campaign_posts",
      "campaign_results",
      "campaign_summary",
      "can_read_asset",
      "can_read_audience",
      "can_read_campaign",
      "can_read_placement",
      "can_read_wallet",
      "can_upload_for",
      "can_view_shared_file",
      "cancel_campaign",
      "cancel_funding",
      "cancel_placement",
      "cancel_withdrawal",
      "change_running_budget",
      "change_setting",
      "confirm_funding",
      "create_advertiser",
      "decide_campaign",
      "decide_campaign_edit",
      "decide_verification",
      "decide_withdrawal",
      "email_health",
      "expired_files",
      "fail_payout",
      "file_expired",
      "finance_checks",
      "finance_overview",
      "has_permission",
      "is_org_member",
      "list_staff",
      "mark_funding_sent",
      "mark_notifications_read",
      "mark_posted",
      "my_permissions",
      "note_deleted_files",
      "open_dispute",
      "owns_evidence_folder",
      "owns_publisher",
      "payout_details",
      "placement_flags",
      "placement_visits",
      "preview_running_budget",
      "publisher_categories",
      "publisher_earnings",
      "publisher_feed",
      "publisher_opportunity",
      "publisher_progress",
      "publisher_saved",
      "record_payout",
      "record_reconciliation",
      "record_refund",
      "reject_funding",
      "remove_social_account",
      "request_withdrawal",
      "resolve_dispute",
      "respond_to_opportunity",
      "reverse_placement",
      "reverse_top_up",
      "review_placement",
      "save_audience",
      "save_campaign_audience",
      "save_campaign_budget",
      "save_campaign_content",
      "save_campaign_details",
      "save_email_choices",
      "save_payout_account",
      "save_publisher_details",
      "save_social_account",
      "send_test_email",
      "set_account_status",
      "set_campaign_match",
      "set_campaign_paused",
      "set_organization_status",
      "set_profile_photo",
      "set_receiving_bank",
      "set_staff_role",
      "set_top_up_whatsapp",
      "staff_activity",
      "staff_campaign_states",
      "staff_overview",
      "start_funding",
      "start_publisher",
      "stop_emails",
      "submit_campaign",
      "submit_evidence",
      "submit_publisher_for_verification",
      "top_up_bank",
      "top_up_contact",
      "update_advertiser",
      "visit_link",
      "withdraw_campaign_edit",
    ]);
  });

  it("pins the search path of every privileged function", async () => {
    const { rows } = await pool.query(`
      select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname in ('public', 'private') and p.prosecdef
        and not coalesce(p.proconfig::text, '') like '%search_path=%'`);
    expect(rows).toEqual([]);
  });
});

describe("staff access", () => {
  it("gives each role only its own permissions", async () => {
    const expected = {
      operations: ["accounts.suspend", "advertisers.read", "advertisers.verify", "campaigns.read", "campaigns.review", "disputes.manage", "files.delete", "matching.manage", "placements.read", "placements.review", "publishers.read", "publishers.verify"],
      finance: ["advertisers.read", "campaigns.read", "finance.read", "publishers.read", "withdrawals.manage"],
      moderator: ["advertisers.read", "campaigns.read", "placements.read", "publishers.read"],
      campaign_manager: [],
    };
    for (const [role, permissions] of Object.entries(expected)) {
      const staff = await createStaff(role);
      expect((await must(staff.client.rpc("my_permissions"))).data, role).toEqual(permissions);
    }
  });

  it("lets operations read profiles but not roles, settings or the audit log", async () => {
    const staff = await createStaff("operations");
    const profiles = await staff.client.from("publishers").select("id").eq("id", publisher.publisherId);
    expect(profiles.data).toHaveLength(1);
    expect((await read(staff.client, "audit_logs")).data).toEqual([]);
    expect((await staff.client.from("user_roles").select("*").neq("user_id", staff.id)).data).toEqual([]);
    expect((await staff.client.from("platform_settings").select("*").eq("is_public", false)).data).toEqual([]);
  });

  it("stops ordinary people raising their own access", async () => {
    for (const person of [publisher, advertiser, stranger]) {
      const grant = await person.client.rpc("set_staff_role", { p_email: person.email, p_role: "administrator", p_grant: true });
      expect(grant.error?.message).toBe("You do not have permission to do this.");
      expect((await person.client.from("user_roles").insert({ user_id: person.id, role_id: crypto.randomUUID() })).error?.code).toBe("42501");
      expect((await person.client.rpc("list_staff")).error?.message).toBe("You do not have permission to do this.");
      expect((await must(person.client.rpc("my_permissions"))).data).toEqual([]);
    }
  });

  it("ignores role claims a person puts in their own sign-up data", async () => {
    await must(stranger.client.auth.updateUser({ data: { role: "administrator", account_status: "active" } }) as never);
    await stranger.client.auth.refreshSession();
    expect((await must(stranger.client.rpc("my_permissions"))).data).toEqual([]);
  });
});

describe("history", () => {
  it("cannot be rewritten, even from the database itself", async () => {
    await expect(pool.query("update public.audit_logs set action = 'x'")).rejects.toThrow("cannot be changed");
    await expect(pool.query("delete from public.legal_acceptances")).rejects.toThrow("cannot be changed");
  });
});
