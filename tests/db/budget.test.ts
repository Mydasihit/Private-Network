import { beforeAll, expect, it } from "vitest";
import { createStaff, must, pool, runningCampaign, submittedPlacement, verifiedPublisher, type Person } from "../support";

let staff: Person;
beforeAll(async () => { staff = await createStaff("operations"); });

const review = (id: string, decision: "approved" | "rejected") => must(staff.client.rpc("review_placement", { p_placement_id: id, p_decision: decision, p_note: "Reason" }));
const status = async (id: string) => (await pool.query("select campaign_status s from campaigns where id = $1", [id])).rows[0].s;
const accept = async (p: Person, opportunity: string) => (await p.client.rpc("accept_opportunity", { p_opportunity_id: opportunity, p_expected_reward: 300 })).error?.message;

it("stops a campaign by itself once its budget is used, and not before", async () => {
  const { business, id, opportunity } = await runningCampaign(staff, 2);
  const [one, two, three] = [await verifiedPublisher(staff), await verifiedPublisher(staff), await verifiedPublisher(staff)];
  const [first, second] = [await submittedPlacement(one, opportunity), await submittedPlacement(two, opportunity)];
  // Every place is held, so nobody new gets in, but a rejection could still open one.
  expect(await accept(three, opportunity)).toContain("All places are taken");
  await review(first, "approved");
  expect(await status(id)).toBe("active");
  await review(second, "rejected");
  expect(await status(id)).toBe("active");
  await review(await submittedPlacement(three, opportunity), "approved");
  expect(await status(id)).toBe("completed");
  const { data } = await must(business.client.from("notifications").select("title"));
  expect(data!.filter((n) => n.title === "Your campaign has used its budget")).toHaveLength(1);
  expect(Number((await must(business.client.rpc("advertiser_balance", { p_advertiser_id: business.advertiserId }))).data![0].reserved)).toBe(0);
  expect(await accept(await verifiedPublisher(staff), opportunity)).toBeDefined();
});
