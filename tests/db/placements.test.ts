import { beforeAll, describe, expect, it } from "vitest";
import {
  anonymous, completePublisher, createStaff, must, passHours, PIXEL, pool, runningCampaign, submittedPlacement, uploadProof,
  verifiedPublisher, type Person, type Publisher,
} from "../support";

let staff: Person;
beforeAll(async () => { staff = await createStaff("operations"); });

type Result = { error: { message: string } | null };
const message = async (call: Result | PromiseLike<Result>) => (await call).error?.message;
const accept = (p: Person, opportunity: string, reward = 300) =>
  p.client.rpc("accept_opportunity", { p_opportunity_id: opportunity, p_expected_reward: reward });
const feedIds = async (p: Person) => (await must(p.client.rpc("publisher_feed", { p_limit: 50 }))).data!.map((o) => o.opportunity_id);
const inFeed = async (p: Person, opportunity: string) => {
  for (let offset = 0; ; offset += 50) {
    const { data } = await must(p.client.rpc("publisher_feed", { p_limit: 50, p_offset: offset }));
    if (data!.some((o) => o.opportunity_id === opportunity)) return true;
    if (data!.length < 50) return false;
  }
};
const respond = (p: Person, opportunity: string, action: string) => p.client.rpc("respond_to_opportunity", { p_opportunity_id: opportunity, p_action: action });
const review = (by: Person, id: string, decision: "approved" | "rejected" | "revision_requested", note = "") =>
  by.client.rpc("review_placement", { p_placement_id: id, p_decision: decision, p_note: note });
/** Sent for review, which is when campaigns become visible. */
const onboarded = async (label: string) => {
  const p = await completePublisher(label);
  await must(p.client.rpc("submit_publisher_for_verification"));
  return p;
};
const one = async (sql: string, ...values: unknown[]) => (await pool.query(sql, values)).rows[0];
const budget = async (id: string) => {
  const r = await one("select allocated_amount a, reserved_amount r, spent_amount s from campaign_budgets where campaign_id = $1", id);
  return [Number(r.a), Number(r.r), Number(r.s)];
};
const status = async (id: string) => (await one("select placement_status s from placements where id = $1", id)).s;
const earnings = async (p: Person) => {
  const { data } = await must(p.client.rpc("publisher_earnings"));
  return [Number(data![0].available), Number(data![0].waiting), Number(data![0].lifetime)];
};
const booksBalance = async () => Number((await one(
  "select coalesce(sum(case entry_side when 'debit' then amount else -amount end), 0) d from ledger_entries")).d);

describe("the feed", () => {
  it("shows running campaigns to everyone, and says who cannot accept", async () => {
    const { opportunity, id, business } = await runningCampaign(staff);
    const lagos = await onboarded("lagos");
    const kano = await verifiedPublisher(staff);
    await must(kano.client.rpc("save_audience", { p_estimated_size: 300, p_typical_status_views: 100, p_segments: [{ type: "location", value: "Kano" }] }));
    expect(await inFeed(lagos, opportunity)).toBe(true);
    expect(await inFeed(kano, opportunity)).toBe(true);
    expect((await must(kano.client.rpc("publisher_opportunity", { p_opportunity_id: opportunity }))).data![0])
      .toMatchObject({ match_percent: 0, fits: false, block: "location", needs: ["Lagos"], missing: ["Lagos"], reasons: [], great_match: false });
    expect(await message(accept(kano, opportunity))).toContain("contacts in other places");
    await must(respond(kano, opportunity, "save"));
    expect((await must(kano.client.rpc("publisher_saved"))).data!.map((o) => o.opportunity_id)).toEqual([opportunity]);
    const found = async (over: { p_search?: string; p_category?: string }) =>
      (await must(lagos.client.rpc("publisher_feed", { p_limit: 50, ...over }))).data!.map((o) => o.opportunity_id);
    expect(await found({ p_category: "Food", p_search: "JOLLOF" })).toContain(opportunity);
    expect(await found({ p_search: "100% nothing_like this" })).toEqual([]);
    expect(await found({ p_category: "Fashion" })).not.toContain(opportunity);
    expect((await must(lagos.client.rpc("publisher_categories"))).data).toContain("Food");
    expect((await must(kano.client.rpc("publisher_categories"))).data).toContain("Food");
    const { data } = await must(lagos.client.rpc("publisher_opportunity", { p_opportunity_id: opportunity }));
    expect(data![0]).toMatchObject({ category: "Food", city: "Ikeja", verified: true, great_match: true, audience: ["Lagos"], match_percent: 100, block: null, missing: [] });
    expect(data![0]).toMatchObject({ reward: 300, business_name: "Mama Tee Foods", reasons: ["Lagos"], places_left: 10, available: true });

    await must(business.client.rpc("set_campaign_paused", { p_campaign_id: id, p_pause: true }));
    expect(await inFeed(lagos, opportunity)).toBe(false);
    await must(business.client.rpc("set_campaign_paused", { p_campaign_id: id, p_pause: false }));
    expect(await inFeed(lagos, opportunity)).toBe(true);
  });

  it("puts the best match first and scores only what the person declared", async () => {
    const wants = async (...segments: [string, string][]) => {
      const { id, opportunity } = await runningCampaign(staff);
      await pool.query("delete from campaign_audience_requirements where campaign_id = $1", [id]);
      for (const [type, value] of segments) {
        await pool.query(`insert into campaign_audience_requirements (campaign_id, requirement_type, requirement_value, matching_priority)
          values ($1, $2, $3, $4)`, [id, type, value, type === "location" ? "required" : "preferred"]);
      }
      return opportunity;
    };
    const [elsewhere, half, best, close, far] = [
      await wants(["location", "Kano"], ["interest", "Food"], ["community", "Family"]),
      await wants(["location", "Lagos"], ["interest", "Football"], ["community", "Colleagues"]),
      await wants(["location", "Lagos"], ["interest", "Food"]),
      await wants(["location", "Lagos"], ["interest", "Food"], ["community", "Colleagues"]),
      await wants(["location", "Kano"], ["interest", "Football"]),
    ];
    const p = await verifiedPublisher(staff);
    await must(p.client.rpc("save_audience", { p_estimated_size: 300, p_typical_status_views: 100, p_segments: [
      { type: "location", value: "Lagos" }, { type: "interest", value: "Food" }, { type: "community", value: "Family" }] }));
    const feed: { opportunity_id: string | null; match_percent: number | null; block: string | null }[] = [];
    for (let offset = 0; ; offset += 50) {
      const { data } = await must(p.client.rpc("publisher_feed", { p_limit: 50, p_offset: offset }));
      feed.push(...data!);
      if (data!.length < 50) break;
    }
    const mine = feed.filter((o) => [elsewhere, half, best, close, far].includes(o.opportunity_id!));
    // At 50% each, the one this person may accept comes before the one they may not.
    expect(mine.map((o) => [o.opportunity_id, o.match_percent, o.block])).toEqual([
      [best, 100, null], [close, 75, null], [half, 50, null], [elsewhere, 50, "location"], [far, 0, "location"]]);
    const scores = feed.map((o) => o.match_percent!);
    expect(scores).toEqual([...scores].sort((a, b) => b - a));

    // Without an audience there is nothing to score, and no number is made up.
    await pool.query("update audience_profiles set effective_to = clock_timestamp() where publisher_id = $1 and effective_to is null", [p.publisherId]);
    const { data } = await must(p.client.rpc("publisher_opportunity", { p_opportunity_id: best }));
    expect(data![0]).toMatchObject({ match_percent: null, block: "location" });
  });

  it("keeps a campaign after it is accepted, even when it is full, until the post is done", async () => {
    const name = `Kept ${crypto.randomUUID()}`;
    const [mine, next, open] = [await runningCampaign(staff, 1), await runningCampaign(staff), await runningCampaign(staff)];
    await pool.query("update campaigns set name = $2 where id = any ($1)", [[mine.id, next.id, open.id], name]);
    // The one left open would come last on closeness, so only the finished post can put it first.
    await pool.query("insert into campaign_audience_requirements (campaign_id, requirement_type, requirement_value, matching_priority) values ($1, 'location', 'Kano', 'required')", [open.id]);
    const [p, other] = [await verifiedPublisher(staff), await verifiedPublisher(staff)];
    const feed = async (who: Person) => (await must(who.client.rpc("publisher_feed", { p_limit: 50, p_search: name }))).data!
      .map((o) => [o.opportunity_id, o.placement_id, o.available]);
    const { data: first } = await must(accept(p, mine.opportunity));
    const { data: second } = await must(accept(p, next.opportunity));
    expect(await feed(p)).toHaveLength(3);
    expect(await feed(p)).toContainEqual([mine.opportunity, first, false]);
    expect((await feed(p)).at(-1)).toEqual([open.opportunity, null, true]);
    expect((await feed(other)).map((o) => o[0])).not.toContain(mine.opportunity);

    await pool.query("update placements set placement_status = 'expired' where id = any ($1)", [[first, second]]);
    expect(await feed(p)).toEqual([[open.opportunity, null, true], [next.opportunity, second, true]]);
  });

  it("shows people their own business's campaign but never lets them accept it", async () => {
    const { opportunity, business } = await runningCampaign(staff);
    const p = await verifiedPublisher(staff);
    await pool.query(`insert into organization_members (organization_id, user_id, membership_role)
      select organization_id, $2, 'member' from advertisers where id = $1`, [business.advertiserId, p.id]);
    expect(await inFeed(p, opportunity)).toBe(true);
    const { data } = await must(p.client.rpc("publisher_opportunity", { p_opportunity_id: opportunity }));
    expect(data![0]).toMatchObject({ block: "own_business", fits: false });
    expect(await message(accept(p, opportunity))).toContain("your own business");
  });

  it("needs a finished profile", async () => {
    const { business } = await runningCampaign(staff);
    expect(await message(business.client.rpc("publisher_feed"))).toContain("Finish your profile");
  });

  it("saves without holding money, hides what people decline, and marks what has ended", async () => {
    const { opportunity, id, business } = await runningCampaign(staff);
    const p = await onboarded("saver");
    await must(respond(p, opportunity, "save"));
    expect(await budget(id)).toEqual([3900, 0, 0]);
    await must(respond(p, opportunity, "decline"));
    expect(await feedIds(p)).not.toContain(opportunity);
    await must(business.client.rpc("cancel_campaign", { p_campaign_id: id }));
    const { data } = await must(p.client.rpc("publisher_saved"));
    expect(data!.map((o) => [o.opportunity_id, o.available])).toEqual([[opportunity, false]]);
    await must(respond(p, opportunity, "unsave"));
    expect((await must(p.client.rpc("publisher_saved"))).data).toEqual([]);
  });

  it("lets our team add or remove someone", async () => {
    const { opportunity, id } = await runningCampaign(staff);
    const p = await onboarded("kano");
    await must(p.client.rpc("save_audience", { p_estimated_size: 300, p_typical_status_views: 100, p_segments: [{ type: "location", value: "Kano" }] }));
    const set = (by: Person, add: boolean) => by.client.rpc("set_campaign_match", { p_campaign_id: id, p_publisher_id: p.publisherId, p_add: add });
    expect(await message(set(p, true))).toBeDefined();
    const block = async () => (await must(p.client.rpc("publisher_opportunity", { p_opportunity_id: opportunity }))).data![0].block;
    expect(await block()).toBe("location");
    await must(set(staff, true));
    expect(await block()).toBeNull();
    expect(await inFeed(p, opportunity)).toBe(true);
    await must(set(staff, false));
    expect(await inFeed(p, opportunity)).toBe(false);
    expect(await message(p.client.rpc("campaign_candidates", { p_campaign_id: id }))).toBeDefined();
  });
});

describe("accepting", () => {
  it("creates one placement, one link and one hold, however many taps", async () => {
    const { opportunity, id } = await runningCampaign(staff);
    const p = await verifiedPublisher(staff);
    const results = await Promise.all([1, 2, 3, 4].map(() => must(accept(p, opportunity))));
    expect(new Set(results.map((r) => r.data)).size).toBe(1);
    expect(await budget(id)).toEqual([3900, 390, 0]);
    const links = await pool.query("select tracking_code from tracking_links l join placements p on p.id = l.placement_id where p.campaign_id = $1", [id]);
    expect(links.rows).toHaveLength(1);
    expect(links.rows[0].tracking_code).toMatch(/^[2-9a-z]{10}$/);
  });

  it("never gives out more places than there is money for", async () => {
    const { opportunity, id } = await runningCampaign(staff, 2);
    const people = await Promise.all([1, 2, 3, 4, 5].map(() => verifiedPublisher(staff)));
    const results = await Promise.all(people.map((p) => accept(p, opportunity)));
    expect(results.filter((r) => !r.error)).toHaveLength(2);
    expect(results.find((r) => r.error)!.error!.message).toContain("All places are taken");
    expect(await budget(id)).toEqual([780, 780, 0]);
    expect((await one("select opportunity_status s from distribution_opportunities where id = $1", opportunity)).s).toBe("filled");
    // Giving one back opens the campaign again.
    const winner = people[results.findIndex((r) => !r.error)];
    const placement = results.find((r) => !r.error)!.data!;
    await must(winner.client.rpc("cancel_placement", { p_placement_id: placement }));
    expect(await budget(id)).toEqual([780, 390, 0]);
    expect(await inFeed(people[results.findIndex((r) => r.error)], opportunity)).toBe(true);
  });

  it("refuses unverified people, a changed reward and other people's campaigns", async () => {
    const { opportunity, business } = await runningCampaign(staff);
    expect(await message(accept(await onboarded("new"), opportunity))).toContain("verify you");
    expect(await message(accept(await verifiedPublisher(staff), opportunity, 900))).toContain("reward has changed");
    expect(await message(accept(business, opportunity))).toBeDefined();
  });

  it("keeps placements, links and proof private", async () => {
    const { opportunity } = await runningCampaign(staff);
    const [p, other] = [await verifiedPublisher(staff), await verifiedPublisher(staff)];
    const id = await submittedPlacement(p, opportunity);
    for (const table of ["placements", "tracking_links", "placement_evidence", "placement_status_history"] as const) {
      expect((await other.client.from(table).select("*")).data, table).toEqual([]);
      expect((await p.client.from(table).select("*")).data!.length, table).toBeGreaterThan(0);
    }
    const { data } = await p.client.from("placement_evidence").select("evidence_storage_path").single();
    expect((await other.client.storage.from("evidence").download(data!.evidence_storage_path!)).error).not.toBeNull();
    expect((await staff.client.storage.from("evidence").download(data!.evidence_storage_path!)).error).toBeNull();
    for (const call of [
      other.client.rpc("mark_posted", { p_placement_id: id }), other.client.rpc("cancel_placement", { p_placement_id: id }),
      other.client.rpc("placement_visits", { p_placement_id: id }), review(p, id, "approved"),
    ]) expect(await message(call)).toBeDefined();
  });
});

describe("links", () => {
  it("count visits and visitors separately, and give a stranger only the address", async () => {
    const { opportunity } = await runningCampaign(staff);
    const p = await verifiedPublisher(staff);
    const { data: id } = await must(accept(p, opportunity));
    const code = (await one("select tracking_code c from tracking_links where placement_id = $1", id)).c;
    const visit = (visitor: string, count = true, c = code) => anonymous().rpc("visit_link", { p_code: c, p_visitor: visitor, p_count: count });
    expect((await must(visit("a"))).data).toBe("https://example.com/jollof");
    await must(visit("a")); // the page loading twice
    await pool.query("update tracking_events set occurred_at = occurred_at - interval '1 minute' where anonymous_visitor_id = 'a'");
    await must(visit("a")); await must(visit("b")); await must(visit("preview", false));
    expect((await must(visit("a", true, "nosuchcode"))).data).toBeNull();
    expect((await must(p.client.rpc("placement_visits", { p_placement_id: id! }))).data).toEqual([{ clicks: 3, people: 2 }]);
    expect((await anonymous().from("tracking_events").select("*")).error).not.toBeNull();
    // Still opens for contacts after the person cancels, but no longer counts.
    await must(p.client.rpc("cancel_placement", { p_placement_id: id! }));
    expect((await must(visit("c"))).data).toBe("https://example.com/jollof");
    expect((await must(p.client.rpc("placement_visits", { p_placement_id: id! }))).data![0].clicks).toBe(3);
  });
});

describe("proof and rewards", () => {
  it("asks for proof only after the post has been up long enough", async () => {
    const { opportunity } = await runningCampaign(staff);
    const p = await verifiedPublisher(staff);
    const { data: id } = await must(accept(p, opportunity));
    const send = async (path?: string) => p.client.rpc("submit_evidence", { p_placement_id: id!, p_storage_path: path ?? (await uploadProof(p)), p_views: 10 });
    expect(await message(await send())).toContain("does not need proof");
    await must(p.client.rpc("mark_posted", { p_placement_id: id! }));
    expect(await message(await send())).toContain("12 hours");
    await passHours(id!, 13);
    expect(await message(await send(`${p.publisherId}/missing.png`))).toContain("did not upload");
    const other = await verifiedPublisher(staff);
    expect(await message(await send(await uploadProof(other)))).toContain("did not upload");
    expect(await message(await send())).toBeUndefined();
    expect(await status(id!)).toBe("submitted");
  });

  it("gives someone who posts late 36 hours from posting, and never less than before", async () => {
    const hoursLeft = async (id: string) => Number((await one("select round(extract(epoch from evidence_due_at - now()) / 3600) h from placements where id = $1", id)).h);
    const { opportunity } = await runningCampaign(staff);
    const [early, late, tooLate] = [await verifiedPublisher(staff), await verifiedPublisher(staff), await verifiedPublisher(staff)];
    const { data: first } = await must(accept(early, opportunity));
    await must(early.client.rpc("mark_posted", { p_placement_id: first! }));
    expect(await hoursLeft(first!)).toBe(48);

    const { data: second } = await must(accept(late, opportunity));
    await passHours(second!, 35);
    await must(late.client.rpc("mark_posted", { p_placement_id: second! }));
    await must(late.client.rpc("mark_posted", { p_placement_id: second! })); // a second tap adds no time
    expect(await hoursLeft(second!)).toBe(36);
    await passHours(second!, 35); // past the old deadline
    await pool.query("select private.advance_placements()");
    await must(late.client.rpc("submit_evidence", { p_placement_id: second!, p_storage_path: await uploadProof(late), p_views: 10 }));
    expect(await status(second!)).toBe("submitted");

    await passHours(first!, 49);
    const { data: third } = await must(accept(tooLate, opportunity));
    await passHours(third!, 37);
    expect(await message(tooLate.client.rpc("mark_posted", { p_placement_id: third! }))).toContain("time to post this has passed");
    await pool.query("select private.advance_placements()");
    expect(await status(first!)).toBe("expired");
  });

  it("pays once, even when two reviewers approve together", async () => {
    const { opportunity, id } = await runningCampaign(staff);
    const p = await verifiedPublisher(staff);
    const placement = await submittedPlacement(p, opportunity);
    expect(await earnings(p)).toEqual([0, 300, 0]);
    const second = await createStaff("operations");
    const results = await Promise.all([review(staff, placement, "approved"), review(second, placement, "approved"), review(staff, placement, "approved")]);
    expect(results.filter((r) => !r.error)).toHaveLength(1);
    expect(await earnings(p)).toEqual([300, 0, 300]);
    expect(await budget(id)).toEqual([3900, 0, 390]);
    expect(await status(placement)).toBe("completed");
    expect(await booksBalance()).toBe(0);
    expect(Number((await one("select sum(amount) a from platform_revenue where campaign_id = $1", id)).a)).toBe(90);
    expect(await message(accept(p, opportunity))).toContain("already taken part");
    const steps = await pool.query("select new_status from placement_status_history where placement_id = $1", [placement]);
    expect(steps.rows).toHaveLength(9);
  });

  it("allows one more try, then a rejection frees the money", async () => {
    const { opportunity, id } = await runningCampaign(staff);
    const p = await verifiedPublisher(staff);
    const placement = await submittedPlacement(p, opportunity);
    expect(await message(review(staff, placement, "revision_requested"))).toContain("Give a reason");
    await must(review(staff, placement, "revision_requested", "The views are cut off"));
    expect(await budget(id)).toEqual([3900, 390, 0]);
    await must(p.client.rpc("submit_evidence", { p_placement_id: placement, p_storage_path: await uploadProof(p), p_views: 80 }));
    expect(await message(review(staff, placement, "revision_requested", "Again"))).toContain("already had another try");
    await must(review(staff, placement, "rejected", "Not the approved image"));
    expect(await budget(id)).toEqual([3900, 0, 0]);
    expect(await message(p.client.rpc("submit_evidence", { p_placement_id: placement, p_storage_path: await uploadProof(p), p_views: 80 }))).toContain("does not need proof");
    expect(await message(accept(p, opportunity))).toContain("already taken part");
    expect(await earnings(p)).toEqual([0, 0, 0]);
  });

  it("warns the reviewer about a screenshot used before", async () => {
    const [one_, two] = [await runningCampaign(staff), await runningCampaign(staff)];
    const bytes = Buffer.concat([PIXEL, Buffer.from(`${one_.id}`)]);
    const seen = async (p: Publisher, opportunity: string) => {
      const id = await submittedPlacement(p, opportunity, bytes);
      return (await one("select metadata ->> 'seen_before' s from placement_evidence where placement_id = $1", id)).s;
    };
    expect(await seen(await verifiedPublisher(staff), one_.opportunity)).toBe("false");
    expect(await seen(await verifiedPublisher(staff), two.opportunity)).toBe("true");
  });

  it("does not let staff approve their own post", async () => {
    const { opportunity } = await runningCampaign(staff);
    const p = await verifiedPublisher(staff);
    const placement = await submittedPlacement(p, opportunity);
    await pool.query("insert into user_roles (user_id, role_id) select $1, id from roles where name = 'operations'", [p.id]);
    expect(await message(review(p, placement, "approved"))).toContain("your own");
  });

  it("honours an accepted post after the business cancels, and returns only the rest", async () => {
    const { opportunity, id, business } = await runningCampaign(staff);
    const [p, late] = [await verifiedPublisher(staff), await verifiedPublisher(staff)];
    const placement = await submittedPlacement(p, opportunity);
    const { data: other } = await must(accept(late, opportunity));
    await must(business.client.rpc("cancel_campaign", { p_campaign_id: id }));
    const wallet = async () => Number((await must(business.client.rpc("advertiser_balance", { p_advertiser_id: business.advertiserId }))).data![0].available);
    expect(await wallet()).toBe(3120);
    await must(review(staff, placement, "approved"));
    expect(await earnings(p)).toEqual([300, 0, 300]);
    await must(late.client.rpc("cancel_placement", { p_placement_id: other! }));
    expect(await wallet()).toBe(3510);
    expect(await booksBalance()).toBe(0);
  });

  it("expires what was never posted or proved, and frees the money", async () => {
    const { opportunity, id } = await runningCampaign(staff);
    const [a, b] = [await verifiedPublisher(staff), await verifiedPublisher(staff)];
    const { data: unposted } = await must(accept(a, opportunity));
    const { data: unproved } = await must(accept(b, opportunity));
    await must(b.client.rpc("mark_posted", { p_placement_id: unproved! }));
    await passHours(unposted!, 37); await passHours(unproved!, 37);
    expect(await message(a.client.rpc("mark_posted", { p_placement_id: unposted! }))).toContain("time to post");
    await pool.query("select private.advance_placements()");
    expect([await status(unposted!), await status(unproved!)]).toEqual(["expired", "awaiting_evidence"]);
    await passHours(unproved!, 12);
    await pool.query("select private.advance_placements()");
    expect(await status(unproved!)).toBe("expired");
    expect(await budget(id)).toEqual([3900, 0, 0]);
  });
});
