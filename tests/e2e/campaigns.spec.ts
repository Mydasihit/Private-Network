import { expect, test } from "@playwright/test";
import { createStaff, draftCampaign, lagosDate, must, PIXEL, runningCampaign, verifiedAdvertiser } from "../support";
import { noSidewaysScroll, shot, signIn } from "./helpers";

test("a business builds, funds and sends a campaign, fixes it, runs it and cancels it", async ({ page, browser }) => {
  test.setTimeout(90_000);
  const staff = await createStaff("operations");
  const business = await verifiedAdvertiser(staff, 5000);
  await signIn(page, business.email);
  await page.getByRole("link", { name: "New campaign" }).click();
  await page.getByRole("textbox", { name: "Campaign name" }).fill("December jollof");
  await page.getByRole("textbox", { name: "Product or service" }).fill("Party jollof");
  await page.getByRole("textbox", { name: "Describe the offer" }).fill("Trays for parties, delivered hot.");
  await page.getByLabel("What do you want most?").selectOption("sales");
  await page.getByLabel("Start date").fill(lagosDate(0));
  await page.getByLabel("End date").fill(lagosDate(-1));
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("This cannot be before the start date.")).toBeVisible();
  await page.getByLabel("End date").fill(lagosDate(7));
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Finish every section")).toBeVisible();

  await page.getByRole("link", { name: /Who to reach/ }).click();
  await expect(page.getByRole("heading", { name: "Who to reach" })).toBeVisible();
  await page.locator("label").filter({ hasText: /^Lagos$/ }).click();
  await page.getByRole("button", { name: "Save" }).click();

  await page.getByRole("link", { name: /What people share/ }).click();
  await page.getByLabel("Image or video").setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("no") });
  await expect(page.getByText("Use a JPG, PNG or WebP image, or an MP4 video.")).toBeVisible();
  await page.getByLabel("Image or video").setInputFiles({ name: "jollof.png", mimeType: "image/png", buffer: PIXEL });
  await expect(page.getByText("jollof.png is ready")).toBeVisible();
  await page.getByRole("textbox", { name: "Words to share" }).fill("Hot jollof for your party.");
  await page.getByRole("textbox", { name: "Web page to open" }).fill("example.com/jollof");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Confirm this to continue.")).toBeVisible();
  await expect(page.getByText("jollof.png is ready")).toBeVisible(); // no second upload on a slow connection
  await page.getByRole("checkbox", { name: /I own this content/ }).check();
  await page.getByRole("button", { name: "Save" }).click();

  await page.getByRole("link", { name: /Reward and budget/ }).click();
  await expect(page.getByLabel("Reward for each person, in naira")).toHaveValue("300");
  await page.getByLabel("How many people should share it?").fill("10");
  await page.getByRole("button", { name: "Save and see the total" }).click();
  const send = page.getByRole("button", { name: "Set aside ₦3,900 and send" });
  await expect(send).toBeVisible();
  await expect(page.getByAltText("Campaign content")).toBeVisible();
  await shot(page, "13-campaign-check");
  await noSidewaysScroll(page);
  await send.click();
  await expect(page.getByText("We are reviewing your campaign")).toBeVisible();
  await expect(page.getByRole("banner").getByRole("link", { name: "Balance: ₦1,100 ready to spend" })).toBeVisible();
  const url = page.url();

  const office = await (await browser.newContext()).newPage();
  await signIn(office, staff.email);
  await expect(office.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  const review = url.replace("/advertiser/", "/admin/");
  await office.goto(review);
  await office.getByLabel("Reason").fill("Say the price");
  await shot(office, "14-campaign-review");
  await noSidewaysScroll(office);
  await office.getByRole("button", { name: "Reject" }).click();
  await expect(office.getByText("Rejected, and the money is back in their balance.")).toBeVisible();

  await page.goto(url);
  await expect(page.getByText("Say the price")).toBeVisible();
  await send.click();
  await expect(page.getByText("We are reviewing your campaign")).toBeVisible();
  await office.goto(review);
  await office.getByRole("button", { name: "Approve" }).click();
  await expect(office.getByText("Approved. They have been told.")).toBeVisible();

  await page.goto(url);
  await expect(page.getByText("Your campaign is approved and running")).toBeVisible();
  await page.getByRole("button", { name: "Pause campaign" }).click();
  await expect(page.getByText("You paused this campaign")).toBeVisible();
  await page.getByText("Cancel this campaign").click();
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Cancel campaign" }).click();
  await expect(page.getByText("Unused money is back in your balance.")).toBeVisible();
  await expect(page.getByRole("banner").getByRole("link", { name: "Balance: ₦5,000 ready to spend" })).toBeVisible();
  await page.goto("/advertiser/balance");
  await expect(page.getByText("₦5,000", { exact: true }).first()).toBeVisible();
  await page.goto("/advertiser");
  await expect(page.getByText("Cancelled")).toBeVisible();
  await shot(page, "15-business");
});

test("a business edits a running campaign, and we check what people see", async ({ page, browser }) => {
  test.setTimeout(60_000);
  const staff = await createStaff("operations");
  const { business, id } = await runningCampaign(staff);
  await signIn(page, business.email);
  await expect(page.getByRole("banner").getByText("₦0")).toBeVisible();
  await page.goto(`/advertiser/campaigns/${id}`);
  await expect(page.getByText("Edit this campaign")).toBeVisible();
  await expect(page.getByRole("link", { name: /Reward and budget/ })).toBeHidden();
  await shot(page, "39-edit-closed");
  await page.getByText("Edit this campaign").click();
  await shot(page, "40-edit-open");
  await page.getByRole("link", { name: /Reward and budget/ }).click();
  await page.getByLabel("How many people should share it?").fill("6");
  await page.getByRole("button", { name: "See what changes" }).click();
  await expect(page.getByText("Goes back to your balance", { exact: true })).toBeVisible();
  await expect(page.getByText("10 now, 6 after")).toBeVisible();
  await shot(page, "35-check-change");
  await noSidewaysScroll(page);
  await page.getByRole("button", { name: "Make this change" }).click();
  await expect(page.getByText("Saved.")).toBeVisible();
  await expect(page.getByRole("banner").getByRole("link", { name: "Balance: ₦1,560 ready to spend" })).toBeVisible();

  await page.getByText("Edit this campaign").click();
  await page.getByRole("link", { name: /What people share/ }).click();
  await page.getByLabel("Words to share").fill("Fresh jollof, delivered today.");
  await page.getByRole("checkbox", { name: /I own this content/ }).check();
  await page.getByRole("button", { name: "Send for review" }).click();
  await expect(page.getByText("We are checking your changes")).toBeVisible();
  await expect(page.getByRole("figure").getByText("Hot jollof, delivered.")).toBeVisible();
  await shot(page, "36-edit-waiting");
  await noSidewaysScroll(page);
  await page.getByText("Edit this campaign").click();
  await page.getByRole("link", { name: /Offer and dates/ }).click();
  await expect(page.getByText(/^Started on/)).toBeVisible();
  await shot(page, "37-edit-dates");

  const office = await (await browser.newContext()).newPage();
  await signIn(office, staff.email);
  await expect(office.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  await office.goto("/admin/campaigns");
  await expect(office.locator(`a[href="/admin/campaigns/${id}"]`).getByText("Changes")).toBeVisible();
  await office.goto(`/admin/campaigns/${id}`);
  await expect(office.getByRole("heading", { name: "Changes to review" })).toBeVisible();
  await shot(office, "38-review-edit");
  await noSidewaysScroll(office);
  await office.getByRole("button", { name: "Approve changes" }).click();
  await expect(office.getByText("The changes are live. They have been told.")).toBeVisible();

  await page.goto(`/advertiser/campaigns/${id}`);
  await expect(page.getByRole("figure").getByText("Fresh jollof, delivered today.")).toBeVisible();
  await expect(page.getByText("We are checking your changes")).toHaveCount(0);
});

test("a scheduled campaign says when it starts, and starts when its date moves to today", async ({ page }) => {
  const staff = await createStaff("operations");
  const business = await verifiedAdvertiser(staff, 5000);
  const id = await draftCampaign(business, { start: 2 });
  await must(business.client.rpc("submit_campaign", { p_campaign_id: id, p_expected_total: 3900 }));
  await must(staff.client.rpc("decide_campaign", { p_campaign_id: id, p_approve: true, p_reason: "" }));
  await signIn(page, business.email);
  await expect(page.getByRole("banner").getByText("₦1,100")).toBeVisible();
  await page.goto(`/advertiser/campaigns/${id}`);
  await expect(page.getByText(/^Approved. It starts on/)).toBeVisible();
  await shot(page, "41-scheduled");
  await noSidewaysScroll(page);
  await page.getByText("Edit this campaign").click();
  await page.getByRole("link", { name: /Offer and dates/ }).click();
  await page.getByLabel("Start date").fill(lagosDate());
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Your campaign is approved and running")).toBeVisible();
});
