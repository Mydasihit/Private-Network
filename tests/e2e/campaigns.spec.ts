import { readFileSync } from "node:fs";
import { devices, expect, test } from "@playwright/test";
import { createStaff, draftCampaign, lagosDate, must, PIXEL, pool, runningCampaign, verifiedAdvertiser, verifiedPublisher } from "../support";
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
  await page.getByLabel("Images and videos").setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("no") });
  await expect(page.getByText("Use a JPG, PNG or WebP image, or an MP4 video.")).toBeVisible();
  await page.getByLabel("Images and videos").setInputFiles({ name: "jollof.png", mimeType: "image/png", buffer: PIXEL });
  await expect(page.getByText("jollof.png is ready")).toBeVisible();
  await page.getByRole("textbox", { name: "Words to share" }).fill("Hot jollof for your party.");
  await page.getByRole("textbox", { name: "Web page to open" }).fill("example.com/jollof");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Confirm this to continue.")).toBeVisible();
  await expect(page.getByText("jollof.png is ready")).toBeVisible(); // no second upload on a slow connection
  await page.getByRole("checkbox", { name: /I own this content/ }).check();
  await page.getByRole("button", { name: "Save" }).click();

  await page.getByRole("link", { name: /Pay and budget/ }).click();
  await expect(page.getByLabel("Reach, always on")).toBeChecked();
  await expect(page.getByLabel("Reach, always on")).toBeDisabled();
  await expect(page.getByLabel("Pay for clicks")).toBeChecked();
  await expect(page.getByLabel("Each person earns, in naira")).toHaveValue("300");
  await expect(page.getByLabel("Budget for posts, in naira")).toHaveValue("19500");
  await expect(page.getByLabel("Budget for clicks, in naira")).toHaveValue("9750");
  await expect(page.getByText("₦29,250")).toBeVisible();
  await shot(page, "60-budget");
  await noSidewaysScroll(page);
  await page.getByLabel("Budget for posts, in naira").fill("100");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("This is less than one post costs, which is ₦390 with our fee.")).toBeVisible();
  await page.getByLabel("Budget for posts, in naira").fill("4,000");
  await expect(page.getByText("Pays for 10 people to post.")).toBeVisible();
  await expect(page.getByText("₦100 stays in your balance")).toBeVisible();
  await page.getByLabel("Pay for clicks").uncheck();
  await expect(page.getByLabel("Budget for clicks, in naira")).toBeHidden();
  await page.getByRole("button", { name: "Save" }).click();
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
  await expect(page.getByRole("link", { name: /Pay and budget/ })).toBeHidden();
  await shot(page, "39-edit-closed");
  await page.getByText("Edit this campaign").click();
  await shot(page, "40-edit-open");
  await page.getByRole("link", { name: /Pay and budget/ }).click();
  await page.getByLabel("Budget for posts, in naira").fill("2340");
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

test("a video over the limit is made smaller on the way up, and keeps its sound", async ({ page }) => {
  const business = await verifiedAdvertiser(await createStaff("operations"), 0);
  const id = await draftCampaign(business);
  await signIn(page, business.email);
  await expect(page.getByRole("banner").getByText("₦0")).toBeVisible();
  await page.goto(`/advertiser/campaigns/${id}/content`);
  // A short 1080p video with empty space at the end, which takes it to 20 MB.
  const space = Buffer.alloc(20 * 1024 * 1024);
  space.writeUInt32BE(space.length, 0);
  space.write("free", 4);
  const buffer = Buffer.concat([readFileSync("tests/files/talk.mp4"), space]);
  await page.getByRole("button", { name: "Remove image 1" }).click();
  await page.getByLabel("Images and videos").setInputFiles({ name: "talk.mp4", mimeType: "video/mp4", buffer });
  await expect(page.getByText(/^Making the video smaller/)).toBeVisible();
  await expect(page.getByText("talk.mp4 is ready")).toBeVisible({ timeout: 30_000 });
  await page.getByRole("checkbox", { name: /I own this content/ }).check();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Saved.")).toBeVisible();
  const video = page.locator("video").filter({ visible: true });
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => [v.videoWidth, v.videoHeight, Math.round(v.duration)])).toEqual([720, 1280, 3]);
  await expect.poll(() => video.evaluate(async (v: HTMLVideoElement & { webkitAudioDecodedByteCount: number }) => {
    v.muted = true;
    await v.play();
    return v.webkitAudioDecodedByteCount > 0;
  })).toBe(true);
  const { rows } = await pool.query("select a.file_size_bytes::int as size, a.mime_type from creative_assets a join campaign_creatives c on c.creative_asset_id = a.id and c.is_primary where c.campaign_id = $1", [id]);
  expect(rows[0].mime_type).toBe("video/mp4");
  expect(rows[0].size).toBeLessThan(2 * 1024 * 1024);

  await page.goto(`/advertiser/campaigns/${id}/content`);
  await page.getByLabel("Images and videos").setInputFiles({ name: "broken.mp4", mimeType: "video/mp4", buffer: space });
  await expect(page.getByText("We could not make this video smaller here.")).toBeVisible();
});

test("a campaign with several files: added while it runs, checked by us, and one chosen by the person posting", async ({ page, browser }) => {
  test.setTimeout(60_000);
  const staff = await createStaff("operations");
  const { business, id, opportunity } = await runningCampaign(staff);
  const name = `Several files ${id.slice(0, 8)}`; // the feed is shared, so it is found by name
  await pool.query("update campaigns set name = $2 where id = $1", [id, name]);
  const person = await verifiedPublisher(staff);
  await signIn(page, business.email);
  await expect(page.getByRole("banner").getByText("₦0")).toBeVisible();
  await page.goto(`/advertiser/campaigns/${id}/content`);
  await page.getByLabel("Images and videos").setInputFiles([
    { name: "face.jpg", mimeType: "image/jpeg", buffer: readFileSync("tests/files/face.jpg") },
    { name: "talk.mp4", mimeType: "video/mp4", buffer: readFileSync("tests/files/talk.mp4") },
  ]);
  await expect(page.getByText("face.jpg is ready")).toBeVisible();
  await expect(page.getByText("talk.mp4 is ready")).toBeVisible();
  await page.getByRole("button", { name: "Show image 2 first" }).click();
  await shot(page, "50-files");
  await noSidewaysScroll(page);
  await page.getByRole("checkbox", { name: /I own this content/ }).check();
  await page.getByRole("button", { name: "Send for review" }).click();
  await expect(page.getByText("1 now, 3 after this change")).toBeVisible();

  const office = await (await browser.newContext()).newPage();
  await signIn(office, staff.email);
  await expect(office.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  await office.goto(`/admin/campaigns/${id}`);
  await expect(office.getByText("New", { exact: true }).filter({ visible: true }).nth(1)).toBeVisible();
  await expect(office.getByAltText("Image 1")).toBeVisible();
  await shot(office, "51-review-files");
  await noSidewaysScroll(office);
  await office.getByRole("button", { name: "Approve changes" }).click();
  await expect(office.getByText("The changes are live. They have been told.")).toBeVisible();

  const phone = await (await browser.newContext({ ...devices["Galaxy S9+"] })).newPage();
  await signIn(phone, person.email);
  await phone.waitForURL(/\/publisher/);
  await phone.goto(`/publisher/feed?q=${encodeURIComponent(name)}`);
  const card = phone.getByRole("article").filter({ hasText: name });
  await expect(card.getByText("1 of 3", { exact: true })).toBeVisible();
  await shot(phone, "52-feed-files");
  await card.getByRole("button", { name: "Next" }).click();
  await expect(card.getByText("2 of 3", { exact: true })).toBeVisible();
  await phone.goto(`/publisher/campaigns/${opportunity}`);
  await phone.getByRole("radio", { name: "Video 3" }).check();
  await phone.getByText("Choose the one you will post").scrollIntoViewIfNeeded();
  await shot(phone, "53-choose-file");
  await noSidewaysScroll(phone);
  await phone.getByRole("button", { name: "Accept opportunity" }).click();
  await expect(phone.getByText("Is it on your Status?")).toBeVisible();
  const { rows } = await pool.query("select creative_snapshot ->> 'asset_type' as type from placements where campaign_id = $1", [id]);
  expect(rows).toEqual([{ type: "video" }]);
});
