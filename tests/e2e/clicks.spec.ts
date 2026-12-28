import { devices, expect, test } from "@playwright/test";
import { createStaff, draftCampaign, must, passHours, PIXEL, pool, uploadProof, verifiedAdvertiser, verifiedPublisher } from "../support";
import { noSidewaysScroll, shot, signIn } from "./helpers";

test("a carousel that pays for posts and clicks, from the budget to the pay", async ({ page, browser }) => {
  test.setTimeout(90_000);
  const staff = await createStaff("operations");
  const business = await verifiedAdvertiser(staff, 20_000);
  const id = await draftCampaign(business);
  const name = `Carousel ${id.slice(0, 8)}`; // the feed is shared, so it is found by name
  await pool.query("update campaigns set name = $2 where id = $1", [id, name]);
  await signIn(page, business.email);
  await expect(page.getByRole("banner").getByText("₦20,000")).toBeVisible();

  await page.goto(`/advertiser/campaigns/${id}/content`);
  await expect(page.getByText("How should people post these?")).toHaveCount(0);
  await page.getByLabel("Images and videos").setInputFiles([1, 2].map((n) => ({ name: `slide-${n}.png`, mimeType: "image/png", buffer: PIXEL })));
  await expect(page.getByText("slide-2.png is ready")).toBeVisible();
  await expect(page.getByRole("radio", { name: /Each person picks one/ })).toBeChecked();
  await page.getByRole("radio", { name: /Everyone posts all of them/ }).check();
  await shot(page, "61-carousel-choice");
  await noSidewaysScroll(page);
  await page.getByRole("checkbox", { name: /I own this content/ }).check();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Saved.")).toBeVisible();

  // This draft already chose to pay for posts only, so clicks stay off until they are turned on.
  await page.getByRole("link", { name: /Pay and budget/ }).click();
  await expect(page.getByText("The amounts we suggest are for a carousel.")).toBeVisible();
  await expect(page.getByLabel("Pay for clicks")).not.toBeChecked();
  await page.getByLabel("Pay for clicks").check();
  await expect(page.getByLabel("The person earns for each click, in naira")).toHaveValue("35");
  await page.getByLabel("The person earns for each click, in naira").fill("20");
  await expect(page.getByLabel("Budget for clicks, in naira")).toHaveValue("1300"); // 5 clicks for each of 10 posts
  await page.getByLabel("Budget for clicks, in naira").fill("520");
  await expect(page.getByText("Pays for 20 clicks.")).toBeVisible();
  await page.getByRole("button", { name: "Use our suggestion, ₦1,300" }).click();
  await expect(page.getByLabel("Budget for clicks, in naira")).toHaveValue("1300");
  await page.getByLabel("Budget for clicks, in naira").fill("520");
  await page.getByRole("button", { name: "Save" }).click();
  const send = page.getByRole("button", { name: "Set aside ₦4,420 and send" });
  await expect(send).toBeVisible();
  await shot(page, "62-check-costs");
  await noSidewaysScroll(page);
  await send.click();
  await expect(page.getByText("We are reviewing your campaign")).toBeVisible();
  await must(staff.client.rpc("decide_campaign", { p_campaign_id: id, p_approve: true }));

  const phone = await (await browser.newContext({ ...devices["Galaxy S9+"] })).newPage();
  const person = await verifiedPublisher(staff);
  await signIn(phone, person.email);
  await phone.waitForURL(/\/publisher/);
  await phone.goto(`/publisher/feed?q=${encodeURIComponent(name)}`);
  const card = phone.getByRole("article").filter({ hasText: name });
  await expect(card.getByText("Up to₦700")).toBeVisible(); // 300 for the post and 20 clicks at 20
  await expect(card.getByText("₦300")).toHaveCount(0);
  await shot(phone, "63-discover-total");
  await noSidewaysScroll(phone);
  await card.getByRole("link", { name: "View opportunity" }).click();
  await expect(phone.getByRole("heading", { name: /You can earn up to/ })).toContainText("₦700");
  await expect(phone.getByText("₦20 each, for up to 20")).toBeVisible();
  await expect(phone.getByText("Up to ₦400")).toBeVisible();
  await expect(phone.getByText("Share all 3 files below on your WhatsApp Status yourself, in order")).toBeVisible();
  await shot(phone, "64-breakdown");
  await noSidewaysScroll(phone);
  await phone.getByRole("button", { name: "Accept opportunity" }).click();
  await expect(phone.getByText("Post all 3 files to your Status")).toBeVisible();
  await expect(phone.getByRole("button", { name: "Share all 3" })).toBeVisible();
  await shot(phone, "65-share-carousel");
  await noSidewaysScroll(phone);

  const placement = /posts\/([0-9a-f-]+)/.exec(phone.url())![1];
  const { rows: [{ code }] } = await pool.query("select tracking_code code from tracking_links where placement_id = $1", [placement]);
  await phone.request.get(`/l/${code}`, { maxRedirects: 0 }); // their own, signed in
  for (let i = 0; i < 2; i++) {
    const visitor = await browser.newContext({ userAgent: "Mozilla/5.0 (Linux; Android 13) Chrome/143.0 Mobile Safari/537.36" });
    for (let twice = 0; twice < 2; twice++) expect((await visitor.request.get(`/l/${code}`, { maxRedirects: 0 })).status()).toBe(302);
    await visitor.close();
  }
  await phone.reload();
  await expect(phone.getByText("2 of up to 30 clicks, ₦20 each")).toBeVisible();
  await shot(phone, "66-click-earnings");
  await noSidewaysScroll(phone);

  await must(person.client.rpc("mark_posted", { p_placement_id: placement }));
  await passHours(placement, 13);
  await must(person.client.rpc("submit_evidence", { p_placement_id: placement, p_storage_path: await uploadProof(person), p_views: 12 }));
  await must(staff.client.rpc("review_placement", { p_placement_id: placement, p_decision: "approved" }));
  // The job that notices odd clicks is tested in tests/db/clicks.test.ts. Here a person decides.
  await pool.query("update placements set click_state = 'review' where id = $1", [placement]);
  const office = await (await browser.newContext()).newPage();
  await signIn(office, staff.email);
  await expect(office.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  await office.goto("/admin/placements");
  await office.locator(`a[href="/admin/placements/${placement}"]`).filter({ hasText: "Check clicks" }).click();
  await expect(office.getByText("These clicks need a decision")).toBeVisible();
  await expect(office.getByText("A carousel. They post all of these, in order.")).toBeVisible();
  await office.getByRole("button", { name: "Refuse the clicks" }).click();
  await expect(office.getByText("Give a reason so they know what went wrong.")).toBeVisible();
  await shot(office, "67-check-clicks");
  await noSidewaysScroll(office);
  await office.getByRole("button", { name: "Pay ₦40 for clicks" }).click();
  await expect(office.getByText("Clicks paid. They have been told.")).toBeVisible();

  await phone.goto("/publisher/earnings");
  await expect(phone.getByText("+₦40")).toBeVisible();
  await expect(phone.getByText("+₦300")).toBeVisible();
  await expect(phone.getByText(/^Clicks, /)).toBeVisible();
  await page.goto(`/advertiser/campaigns/${id}/results`);
  await expect(page.getByText("Clicks you paid for")).toBeVisible();
  await expect(page.getByText("₦52", { exact: true })).toBeVisible();
  await shot(page, "68-results");
  await noSidewaysScroll(page);

  // Raising the budget for clicks while it runs.
  await page.goto(`/advertiser/campaigns/${id}/budget`);
  await page.getByLabel("Budget for clicks, in naira").fill("780");
  await expect(page.getByText("Pays for 30 clicks, with 2 already counted.")).toBeVisible();
  await page.getByRole("button", { name: "See what changes" }).click();
  await expect(page.getByText("20 now, 30 after")).toBeVisible();
  await expect(page.getByText("Comes out of your balance")).toBeVisible();
  await shot(page, "69-raise-clicks");
  await noSidewaysScroll(page);
  await page.getByRole("button", { name: "Make this change" }).click();
  await expect(page.getByText("Saved.")).toBeVisible();
});
