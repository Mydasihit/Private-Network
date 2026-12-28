import { expect, test } from "@playwright/test";
import { createStaff, passHours, PIXEL, pool, runningCampaign, verifiedPublisher } from "../support";
import { noSidewaysScroll, shot, signIn } from "./helpers";

test("a publisher finds a campaign, shares it, proves it and is paid", async ({ page, browser }) => {
  test.setTimeout(90_000);
  const staff = await createStaff("operations");
  const { id, opportunity } = await runningCampaign(staff, 3);
  await pool.query("update campaigns set name = $2 where id = $1", [id, `Jollof ${id.slice(0, 6)}`]);
  const name = `Jollof ${id.slice(0, 6)}`;
  // A different person per run always starts with an empty history, but the feed is shared, so close older campaigns.
  await pool.query("update distribution_opportunities set opportunity_status = 'paused' where id <> $1 and opportunity_status = 'open'", [opportunity]);
  const person = await verifiedPublisher(staff);

  // Stand in for the phone's share menu, which a test browser does not have.
  await page.addInitScript(() => {
    const shared: unknown[] = [];
    Object.assign(window, { shared });
    Object.assign(navigator, {
      canShare: () => true,
      share: async (d: ShareData) => { shared.push({ text: d.text, files: d.files?.map((f) => f.type) }); },
    });
  });
  await signIn(page, person.email);
  await expect(page.getByRole("heading", { name: /Good (morning|afternoon|evening), / })).toBeVisible();
  const card = page.getByRole("article").filter({ hasText: name });
  await expect(card.getByText("100% match")).toBeVisible();
  await expect(card.getByText("₦300")).toBeVisible();
  await card.getByRole("button", { name: "Save" }).click();
  await expect(card.getByRole("button", { name: "Saved" })).toBeVisible();
  await expect(page.getByText("That is everything for now.")).toBeVisible();
  await shot(page, "16-feed");
  await noSidewaysScroll(page);
  await page.getByRole("searchbox", { name: "Find opportunities" }).fill("no such thing");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Nothing here matches your search.")).toBeVisible();
  await page.getByRole("searchbox", { name: "Find opportunities" }).fill(name);
  await page.keyboard.press("Enter");
  await expect(page.getByRole("article")).toHaveCount(1);
  await page.getByRole("link", { name: "Saved", exact: true }).click();
  await expect(page.getByText("Saving does not hold a place for you.")).toBeVisible();
  await page.getByRole("article").filter({ hasText: name }).getByRole("link", { name: "View opportunity" }).click();
  await expect(page.getByRole("heading", { name: "Requirements" })).toBeVisible();
  await expect(page.getByRole("main").getByText("Take your screenshot between 12 and 24 hours after posting.")).toBeVisible();
  await shot(page, "17-campaign");
  await noSidewaysScroll(page);
  await page.getByRole("button", { name: "Accept opportunity" }).click();

  await expect(page.getByRole("heading", { name: "Is it on your Status?" })).toBeVisible();
  const placement = /posts\/([0-9a-f-]+)/.exec(page.url())![1];
  await page.getByRole("button", { name: "Share image" }).click();
  await expect(page.getByText("If the words are missing, paste them.")).toBeVisible();
  const shared = await page.evaluate(() => (window as unknown as { shared: { text: string; files: string[] }[] }).shared);
  expect(shared).toHaveLength(1);
  expect(shared[0].files).toEqual(["image/png"]);
  const link = /https?:\/\/\S+\/l\/[2-9a-z]{10}/.exec(shared[0].text)![0];
  await expect(page.getByRole("main").getByText("Take your screenshot between 12 and 24 hours after posting.")).toBeVisible();
  await shot(page, "18-share");
  await noSidewaysScroll(page);
  await page.getByRole("button", { name: "I have posted it" }).click();
  await expect(page.getByText("Leave it up for now")).toBeVisible();
  await expect(page.getByRole("main").getByText("Take your screenshot between 12 and 24 hours after posting.")).toBeVisible();
  await shot(page, "18-wait");
  await page.goto("/publisher/feed");
  await expect(card.getByText("You accepted this")).toBeVisible();
  await expect(card.getByText("Send proof")).toBeVisible();
  await shot(page, "46-feed-accepted");
  await noSidewaysScroll(page);
  await card.getByRole("link", { name: "Open my post" }).click();
  await expect(page.getByText("Leave it up for now")).toBeVisible();

  // WhatsApp's preview, then two contacts, one of whom loads it twice at once.
  await page.request.get(link, { maxRedirects: 0, headers: { "user-agent": "WhatsApp/2.24 A" } });
  for (const visits of [2, 1]) {
    const contact = await browser.newContext({ userAgent: "Mozilla/5.0 (Linux; Android 13) Chrome/143.0 Mobile Safari/537.36" });
    for (let i = 0; i < visits; i++) {
      const response = await contact.request.get(link, { maxRedirects: 0 });
      expect(response.status()).toBe(302);
      expect(response.headers().location).toBe("https://example.com/jollof");
    }
    await contact.close();
  }
  await passHours(placement, 13);
  await page.reload();
  await expect(page.locator("dd").getByText("2", { exact: true })).toHaveCount(2);
  await expect(page.getByRole("main").getByText("Take your screenshot between 12 and 24 hours after posting.")).toBeVisible();
  await page.getByLabel("Screenshot").setInputFiles({ name: "status.png", mimeType: "image/png", buffer: Buffer.concat([PIXEL, Buffer.from(placement)]) });
  await expect(page.getByText("status.png is ready")).toBeVisible();
  await page.getByRole("button", { name: "Send proof" }).click();
  await expect(page.getByText("Enter the number your Status shows")).toBeVisible();
  await page.getByLabel("How many views does it show?").fill("85");
  await shot(page, "19-proof");
  await page.getByRole("button", { name: "Send proof" }).click();
  await expect(page.getByText("We are checking your proof")).toBeVisible();

  const office = await (await browser.newContext()).newPage();
  await signIn(office, staff.email);
  await expect(office.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  await office.goto(`/admin/placements/${placement}`);
  await expect(office.getByAltText("Screenshot sent as proof")).toBeVisible();
  await shot(office, "20-check-proof");
  await noSidewaysScroll(office);
  await office.getByRole("button", { name: "Approve and pay ₦300" }).click();
  await expect(office.getByText("Approved and paid. They have been told.")).toBeVisible();
  await office.goto(`/admin/campaigns/${id}/people?q=nobody-here`);
  await expect(office.getByText("Nobody found.")).toBeVisible();
  const { rows } = await pool.query("update profiles set full_name = $2 where id = $1 returning full_name", [person.id, `Ada ${placement.slice(0, 6)}`]);
  await office.goto(`/admin/campaigns/${id}/people?q=${rows[0].full_name}`);
  await expect(office.getByText("Accepted")).toBeVisible();

  await page.reload();
  await expect(page.getByText("₦300 added to your earnings")).toBeVisible();
  await page.getByRole("link", { name: "My Posts", exact: true }).click();
  await page.getByRole("link", { name: "Approved", exact: true }).click();
  await expect(page.getByRole("listitem").getByText("Approved", { exact: true }).first()).toBeVisible();
  await page.getByRole("link", { name: "Earnings", exact: true }).click();
  await expect(page.getByText("Ready to withdraw", { exact: true })).toBeVisible();
  await expect(page.getByText("+₦300")).toBeVisible();
  await shot(page, "21-earnings");
  await noSidewaysScroll(page);
});

test("a broken link says so", async ({ page }) => {
  await page.goto("/l/nosuchcode");
  await expect(page.getByRole("heading", { name: "This link does not work" })).toBeVisible();
});

test("a publisher sees a frame of a video, and plays it in the feed and on the campaign", async ({ page }) => {
  const staff = await createStaff("operations");
  const { id } = await runningCampaign(staff, 3, true);
  const name = `Clip ${id.slice(0, 6)}`;
  await pool.query("update campaigns set name = $2 where id = $1", [id, name]);
  await signIn(page, (await verifiedPublisher(staff)).email);
  await expect(page.getByRole("heading", { name: /Good (morning|afternoon|evening), / })).toBeVisible();
  await page.goto(`/publisher/feed?q=${encodeURIComponent(name)}`);
  const state = (v: HTMLVideoElement) => ({ frame: v.readyState >= 2, paused: v.paused, controls: v.controls });
  const video = page.getByLabel(`Video for ${name}`, { exact: true });
  await expect.poll(() => video.evaluate(state)).toEqual({ frame: true, paused: true, controls: false });
  await shot(page, "42-video-card");
  await page.getByRole("button", { name: `Play the video for ${name}` }).click();
  await expect.poll(() => video.evaluate(state)).toEqual({ frame: true, paused: false, controls: true });
  await shot(page, "43-video-playing");
  await noSidewaysScroll(page);

  await page.getByRole("link", { name: "View opportunity" }).click();
  await expect(page.getByRole("heading", { name: "Requirements" })).toBeVisible();
  const header = page.getByLabel(`Video for ${name}`, { exact: true }).filter({ visible: true });
  await expect.poll(() => header.evaluate(state)).toEqual({ frame: true, paused: true, controls: false });
  expect(await page.evaluate(() => [...document.querySelectorAll("video")].every((v) => v.paused))).toBe(true);
  await shot(page, "44-video-campaign");
  await page.getByRole("button", { name: `Play the video for ${name}` }).click();
  await expect.poll(() => header.evaluate(state)).toMatchObject({ paused: false });
  await shot(page, "45-video-campaign-playing");
  await noSidewaysScroll(page);
});
