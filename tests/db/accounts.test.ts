import { afterAll, describe, expect, it } from "vitest";
import {
  business, completePublisher, consent, createAdvertiser, createPerson, createStaff, details, giveRole, must,
  openCase, pool, uniquePhone, type Person,
} from "../support";

afterAll(() => pool.end());

const publisherRow = async (person: Person) =>
  (await must(person.client.from("publishers").select("*").single())).data!;
const message = async (call: PromiseLike<{ error: { message: string } | null }>) => (await call).error?.message;
const approve = (staff: Person, id: string) =>
  staff.client.rpc("decide_verification", { p_case_id: id, p_approve: true });
const reject = (staff: Person, id: string, reason = "Name does not match") =>
  staff.client.rpc("decide_verification", { p_case_id: id, p_approve: false, p_reason: reason });

const yearsAgo = (years: number, plusDays = 0) => {
  const d = new Date(Date.now() + 3_600_000); // Lagos is one hour ahead of UTC
  d.setUTCFullYear(d.getUTCFullYear() - years);
  d.setUTCDate(d.getUTCDate() + plusDays);
  return d.toISOString().slice(0, 10);
};

describe("publisher sign-up", () => {
  it("creates a profile, records consent and starts as pending", async () => {
    const person = await createPerson("pub");
    await must(person.client.rpc("start_publisher", consent));
    const row = await publisherRow(person);
    expect(row).toMatchObject({ publisher_status: "pending", verification_status: "unverified" });
    const legal = await person.client.from("legal_acceptances").select("document, version").order("document");
    expect(legal.data).toEqual([
      { document: "privacy", version: "draft-1" },
      { document: "terms", version: "draft-1" },
    ]);
  });

  it("needs consent to the current terms", async () => {
    const person = await createPerson("pub");
    expect(await message(person.client.rpc("start_publisher", { ...consent, p_terms_version: "old" }))).toContain("current terms");
    expect((await person.client.from("publishers").select("id")).data).toEqual([]);
  });

  it("creates one publisher when tapped twice at once", async () => {
    const person = await createPerson("pub");
    const results = await Promise.all([1, 2, 3].map(() => must(person.client.rpc("start_publisher", consent))));
    expect(new Set(results.map((r) => r.data)).size).toBe(1);
  });

  it("accepts someone who turns 18 today and refuses someone a day younger", async () => {
    const person = await createPerson("pub");
    await must(person.client.rpc("start_publisher", consent));
    expect(await message(person.client.rpc("save_publisher_details", details({ p_date_of_birth: yearsAgo(18, 1) }))))
      .toBe("You must be 18 or older to be a publisher.");
    await must(person.client.rpc("save_publisher_details", details({ p_date_of_birth: yearsAgo(18) })));
  });

  it("refuses a phone number that belongs to someone else", async () => {
    const phone = uniquePhone();
    await completePublisher("first", { p_phone: phone });
    const second = await createPerson("second");
    await must(second.client.rpc("start_publisher", consent));
    expect(await message(second.client.rpc("save_publisher_details", details({ p_phone: phone })))).toContain("already used");
  });
});

describe("publisher profile", () => {
  it("measures progress and blocks an incomplete submission", async () => {
    const person = await createPerson("pub");
    await must(person.client.rpc("start_publisher", consent));
    const before = (await must(person.client.rpc("publisher_progress"))).data as { percent: number; missing: string[] };
    expect(before.missing).toContain("date_of_birth");
    expect(await message(person.client.rpc("submit_publisher_for_verification"))).toContain("Finish your profile");

    const done = await completePublisher("pub");
    const after = (await must(done.client.rpc("publisher_progress"))).data as { percent: number; missing: string[] };
    expect(after.missing).toEqual([]);
    expect(after.percent).toBeGreaterThan(before.percent);
    expect(after.percent).toBeLessThan(100); // gender is optional and was left blank
  });

  it("keeps every version of an audience and marks it as declared", async () => {
    const person = await completePublisher("pub");
    await must(person.client.rpc("save_audience", {
      p_estimated_size: 500, p_typical_status_views: 200,
      p_segments: [{ type: "location", value: "Abuja" }, { type: "location", value: "Abuja" }],
    }));
    const { data } = await person.client.from("audience_profiles").select("*, audience_segments(*)").order("version");
    expect(data).toHaveLength(2);
    expect(data![0].effective_to).not.toBeNull();
    expect(data![1]).toMatchObject({ version: 2, effective_to: null, data_source: "declared", estimated_audience_size: 500 });
    expect(data![1].audience_segments).toHaveLength(1);
  });

  it("refuses audience claims that do not add up", async () => {
    const person = await completePublisher("pub");
    const save = (size: number, views: number, segments: unknown) =>
      person.client.rpc("save_audience", { p_estimated_size: size, p_typical_status_views: views, p_segments: segments as never });
    expect(await message(save(100, 200, [{ type: "location", value: "Lagos" }]))).toContain("more than your audience");
    expect(await message(save(100, 50, []))).toContain("at least one");
    expect(await message(save(100, 50, [{ type: "salary", value: "high" }]))).toContain("not valid");
  });
});

describe("publisher verification", () => {
  it("activates an approved publisher, tells them and records who decided", async () => {
    const person = await completePublisher("pub");
    const staff = await createStaff("operations");
    await must(person.client.rpc("submit_publisher_for_verification"));
    await must(person.client.rpc("submit_publisher_for_verification")); // a second tap changes nothing
    const id = await openCase({ user: person.id });
    await must(approve(staff, id));
    expect(await publisherRow(person)).toMatchObject({ publisher_status: "active", verification_status: "verified" });
    expect((await person.client.from("notifications").select("title")).data).toEqual([{ title: "You are verified" }]);
    const { rows } = await pool.query("select action_type from administrative_actions where admin_user_id = $1", [staff.id]);
    expect(rows).toEqual([{ action_type: "verification.approved" }]);
    expect(await message(approve(staff, id))).toContain("already been decided");
  });

  it("needs a reason to reject, and lets the person try again", async () => {
    const person = await completePublisher("pub");
    const staff = await createStaff("operations");
    await must(person.client.rpc("submit_publisher_for_verification"));
    const id = await openCase({ user: person.id });
    expect(await message(reject(staff, id, " "))).toContain("Give a reason");
    await must(reject(staff, id));
    expect(await publisherRow(person)).toMatchObject({ publisher_status: "pending", verification_status: "rejected" });
    await must(person.client.rpc("submit_publisher_for_verification"));
    expect(await openCase({ user: person.id })).not.toBe(id);
  });

  it("takes one decision when two reviewers decide at once", async () => {
    const person = await completePublisher("pub");
    const [a, b] = [await createStaff("operations"), await createStaff("operations")];
    await must(person.client.rpc("submit_publisher_for_verification"));
    const id = await openCase({ user: person.id });
    const results = await Promise.all([approve(a, id), reject(b, id)]);
    expect(results.filter((r) => r.error)).toHaveLength(1);
  });

  it("is refused to other roles, to the person themselves and for unknown cases", async () => {
    const person = await completePublisher("pub");
    await must(person.client.rpc("submit_publisher_for_verification"));
    const id = await openCase({ user: person.id });
    const denied = "You do not have permission to do this.";
    expect(await message(approve(await createStaff("finance"), id))).toBe(denied);
    expect(await message(approve(await createPerson("x"), id))).toBe(denied);
    expect(await message(approve(await createPerson("x"), crypto.randomUUID()))).toBe(denied);
    await giveRole(person.id, "operations");
    expect(await message(approve(person, id))).toContain("your own account");
  });

  it("ends when a verified person changes their name", async () => {
    const phone = uniquePhone();
    const person = await completePublisher("pub", { p_phone: phone });
    const staff = await createStaff("operations");
    await must(person.client.rpc("submit_publisher_for_verification"));
    expect(await message(person.client.rpc("save_publisher_details", details({ p_phone: phone, p_full_name: "Someone Else" }))))
      .toContain("cannot change while");
    await must(approve(staff, await openCase({ user: person.id })));
    await must(person.client.rpc("save_publisher_details", details({ p_phone: phone, p_city: "Surulere" })));
    expect((await publisherRow(person)).verification_status).toBe("verified");
    await must(person.client.rpc("save_publisher_details", details({ p_phone: phone, p_full_name: "Someone Else" })));
    expect(await publisherRow(person)).toMatchObject({ publisher_status: "pending", verification_status: "unverified" });
  });

  it("cannot be sidestepped by emptying the profile after sending it", async () => {
    const phone = uniquePhone();
    const person = await completePublisher("pub", { p_phone: phone });
    const staff = await createStaff("operations");
    await must(person.client.rpc("submit_publisher_for_verification"));
    await must(person.client.rpc("save_publisher_details", details({ p_phone: phone, p_city: "" })));
    expect(await message(approve(staff, await openCase({ user: person.id })))).toContain("no longer complete");
  });
});

describe("advertisers", () => {
  it("start as pending and become verified on approval", async () => {
    const person = await createAdvertiser("adv");
    const staff = await createStaff("operations");
    const status = async () => (await must(person.client.from("advertisers").select("verification_status").single())).data;
    expect(await status()).toEqual({ verification_status: "pending" });
    await must(approve(staff, await openCase({ advertiser: person.advertiserId })));
    expect(await status()).toEqual({ verification_status: "verified" });
  });

  it("have one business per owner, even on a double tap", async () => {
    const person = await createPerson("adv");
    const create = () => person.client.rpc("create_advertiser", { ...business(), ...consent });
    const results = await Promise.all([create(), create()]);
    expect(results.filter((r) => r.error)).toHaveLength(1);
  });

  it("cannot edit each other", async () => {
    const [a, b] = [await createAdvertiser("a"), await createAdvertiser("b")];
    expect(await message(a.client.rpc("update_advertiser", { p_advertiser_id: b.advertiserId, ...business() }))).toBe("You cannot edit this business.");
  });

  it("go back to review when a verified business changes its name", async () => {
    const person = await createAdvertiser("adv");
    const staff = await createStaff("operations");
    await must(approve(staff, await openCase({ advertiser: person.advertiserId })));
    await must(person.client.rpc("update_advertiser", { p_advertiser_id: person.advertiserId, ...business({ p_city: "Lekki" }) }));
    expect(await openCase({ advertiser: person.advertiserId })).toBeUndefined();
    await must(person.client.rpc("update_advertiser", { p_advertiser_id: person.advertiserId, ...business({ p_business_name: "New Name" }) }));
    expect(await openCase({ advertiser: person.advertiserId })).toBeDefined();
  });

  it("can fix a rejected application", async () => {
    const person = await createAdvertiser("adv");
    const staff = await createStaff("operations");
    await must(reject(staff, await openCase({ advertiser: person.advertiserId })));
    await must(person.client.rpc("update_advertiser", { p_advertiser_id: person.advertiserId, ...business() }));
    expect(await openCase({ advertiser: person.advertiserId })).toBeDefined();
  });

  it("cannot use a script address as a website", async () => {
    const person = await createPerson("adv");
    expect(await message(person.client.rpc("create_advertiser", { ...business({ p_website: "javascript:alert(1)" }), ...consent }))).toContain("Website must start");
  });
});

describe("suspension and staff roles", () => {
  it("stops a suspended person acting, and they cannot undo it", async () => {
    const person = await completePublisher("pub");
    const staff = await createStaff("operations");
    await must(staff.client.rpc("set_account_status", { p_user_id: person.id, p_suspend: true, p_reason: "Fake screenshots" }));
    expect(await message(person.client.rpc("submit_publisher_for_verification"))).toContain("suspended");
    expect(await message(person.client.rpc("set_account_status", { p_user_id: person.id, p_suspend: false, p_reason: "x" }))).toContain("suspended");
    await must(staff.client.rpc("set_account_status", { p_user_id: person.id, p_suspend: false, p_reason: "Cleared" }));
    await must(person.client.rpc("submit_publisher_for_verification"));
  });

  it("removes a suspended staff member's access at once", async () => {
    const [admin, staff] = [await createStaff("administrator"), await createStaff("operations")];
    expect(await message(staff.client.rpc("set_account_status", { p_user_id: admin.id, p_suspend: true, p_reason: "x" }))).toContain("Only an administrator");
    await must(admin.client.rpc("set_account_status", { p_user_id: staff.id, p_suspend: true, p_reason: "Left the team" }));
    expect((await must(staff.client.rpc("my_permissions"))).data).toEqual([]);
    expect((await staff.client.from("publishers").select("id")).data).toEqual([]);
  });

  it("lets only administrators give and remove staff roles", async () => {
    const [admin, person] = [await createStaff("administrator"), await createPerson("new")];
    const set = (by: Person, grant: boolean) =>
      by.client.rpc("set_staff_role", { p_email: person.email.toUpperCase(), p_role: "operations", p_grant: grant });
    await must(set(admin, true));
    expect((await must(person.client.rpc("my_permissions"))).data).toContain("publishers.verify");
    expect(await message(set(person, true))).toBe("You do not have permission to do this.");
    await must(set(admin, false));
    expect((await must(person.client.rpc("my_permissions"))).data).toEqual([]);
  });

  it("creates the first administrator only once and never from the app", async () => {
    const admin = await createStaff("administrator");
    await expect(pool.query("select private.make_first_administrator($1)", [admin.email])).rejects.toThrow("already exists");
    expect((await admin.client.rpc("make_first_administrator" as never, { p_email: admin.email } as never)).error).not.toBeNull();
  });
});
