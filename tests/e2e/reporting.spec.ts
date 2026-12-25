import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { anonymous, createStaff, must, PIXEL, pool, runningCampaign, submittedPlacement, verifiedPublisher } from "../support";
import { noSidewaysScroll, shot, signIn } from "./helpers";

test("a business reads its results and reports a problem, and staff see it", async ({ page, browser }) => {
  test.setTimeout(120_000);
  const staff = await createStaff("operations");
  const { business, id, opportunity } = await runningCampaign(staff);
  const bytes = Buffer.concat([PIXEL, Buffer.from(randomUUID())]);
  const [first, second] = [await verifiedPublisher(staff), await verifiedPublisher(staff)];
  const good = await submittedPlacement(first, opportunity, bytes);
  const copied = await submittedPlacement(second, opportunity, bytes);
  const { rows } = await pool.query("select tracking_code c from tracking_links where placement_id = $1", [good]);
  for (const v of ["a", "b", "c"]) await must(anonymous().rpc("visit_link", { p_code: rows[0].c, p_visitor: v, p_count: true }));
  await must(staff.client.rpc("review_placement", { p_placement_id: good, p_decision: "approved", p_note: "" }));

  await signIn(page, business.email);
  await expect(page.getByText("Approved posts")).toBeVisible();
  await shot(page, "26-business-home");
  await noSidewaysScroll(page);
  await page.getByRole("link", { name: /December jollof/ }).first().click();
  await page.getByRole("link", { name: "See results" }).click();
  await expect(page.getByRole("heading", { name: "Results", exact: true })).toBeVisible();
  await expect(page.getByText("₦130")).toBeVisible(); // 390 naira over 3 clicks
  await expect(page.getByText("Clicks are not how many people saw a post.")).toBeVisible();
  await expect(page.getByText("Ada Obi")).toHaveCount(0);
  await noSidewaysScroll(page);
  await shot(page, "27-results");
  await page.getByLabel("To", { exact: true }).fill("2020-01-01");
  await page.getByRole("button", { name: "Show" }).click();
  await expect(page.getByText("None yet")).toBeVisible();
  await page.goto(`/advertiser/campaigns/${id}/results`);
  await page.getByText("Report a problem").click();
  await page.getByLabel("What is wrong with it?").fill("The price in the picture is cut off.");
  await page.getByRole("button", { name: "Send report" }).click();
  await expect(page.getByText("You reported this post.")).toBeVisible();

  await page.getByRole("link", { name: /Notifications/ }).click();
  await expect(page.getByText("Money added to your wallet")).toBeVisible();
  await noSidewaysScroll(page);
  await shot(page, "28-news");
  await page.getByRole("button", { name: "Mark all as read" }).click();
  await expect(page.getByRole("button", { name: "Mark all as read" })).toHaveCount(0);

  const desk = await (await browser.newContext()).newPage();
  await signIn(desk, staff.email);
  await expect(desk.getByText("Disputes waiting")).toBeVisible();
  await expect(desk.getByText("Our revenue")).toHaveCount(0);
  await noSidewaysScroll(desk);
  await shot(desk, "29-staff-overview");
  await desk.goto(`/admin/placements/${copied}`);
  await expect(desk.getByText("This exact screenshot was sent for another post.")).toBeVisible();
  await shot(desk, "30-flags");
  await noSidewaysScroll(desk);
  await desk.goto("/admin/people?q=Ada");
  await desk.getByRole("link", { name: /Ada Obi/ }).first().click();
  await expect(desk).toHaveURL(/\/admin\/cases\//);
  await desk.goto("/admin/people?show=businesses&q=Mama");
  await expect(desk.getByRole("link", { name: /Mama Tee Foods/ }).first()).toBeVisible();
  await noSidewaysScroll(desk);

  // Operations cannot reach settings.
  await desk.goto("/admin/settings");
  await expect(desk.getByLabel("Our fee, percent of the reward")).toHaveCount(0);
});

test("an administrator changes a setting, and staff delete old files", async ({ page, browser }) => {
  test.setTimeout(90_000);
  const [admin, staff] = [await createStaff("administrator"), await createStaff("operations")];
  await signIn(page, admin.email);
  await page.getByRole("link", { name: "Settings" }).click();
  await expect(page.getByLabel("Our fee, percent of the reward")).toHaveValue("30");
  await shot(page, "31-settings");
  await noSidewaysScroll(page);
  const video = page.locator("form", { has: page.getByLabel("Suggested reward for a video, naira") });
  await video.getByRole("textbox").fill("lots");
  await video.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Enter a number.")).toBeVisible();
  await video.getByRole("textbox").fill("₦600");
  await video.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Saved.")).toBeVisible();

  const owner = await verifiedPublisher(staff);
  const path = `${owner.publisherId}/${randomUUID()}.png`;
  await must(owner.client.storage.from("evidence").upload(path, PIXEL, { contentType: "image/png" }));
  await pool.query("update storage.objects set created_at = now() - interval '3 days' where name = $1", [path]);
  const desk = await (await browser.newContext()).newPage();
  await signIn(desk, staff.email);
  await desk.getByRole("link", { name: "Old files" }).click();
  await shot(desk, "32-old-files");
  await noSidewaysScroll(desk);
  await desk.getByRole("button", { name: /^Delete \d+ files?$/ }).click();
  await expect(desk.getByText("Nothing to delete.")).toBeVisible();
  expect((await pool.query("select 1 from storage.objects where name = $1", [path])).rows).toHaveLength(0);
});
