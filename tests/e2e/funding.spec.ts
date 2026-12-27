import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { business as details, consent, createAdvertiser, createStaff, draftCampaign, must, openCase, pool, verifiedAdvertiser } from "../support";
import { noSidewaysScroll, openAdmin, shot, signIn } from "./helpers";

// Straight in the database, because changing a name in the app ends its verification.
const rename = (id: string, name: string) => pool.query("update advertisers set business_name = $2 where id = $1", [id, name]);

test("a business sends a transfer, and finance adds it and corrects a mistake", async ({ page, browser }) => {
  const business = await createAdvertiser("topup");
  const name = `Topup ${business.advertiserId.slice(0, 8)}`;
  await rename(business.advertiserId, name);
  await signIn(page, business.email);
  await page.getByRole("link", { name: "Balance", exact: true }).click();
  await expect(page.getByText("You can top up once your business is verified.")).toBeVisible();
  await expect(page.getByRole("banner").getByRole("link", { name: "Balance: ₦0 ready to spend" })).toBeVisible();

  const staff = await createStaff("operations");
  await must(staff.client.rpc("decide_verification", { p_case_id: await openCase({ advertiser: business.advertiserId }), p_approve: true }));
  await page.reload();
  await expect(page.getByText("0000000000")).toBeVisible();
  await expect(page.getByText(name)).toBeVisible();
  const chat = new URL((await page.getByRole("link", { name: "Top up on WhatsApp" }).getAttribute("href"))!);
  expect(chat.origin + chat.pathname).toBe("https://wa.me/2348000000000");
  expect(chat.searchParams.get("text")).toBe(`Hello, please top up my business, ${name}, on Private Network.`);
  await shot(page, "11-top-up");
  await noSidewaysScroll(page);

  // Someone who has a business of their own cannot add money to it.
  const finance = await createStaff("finance");
  const { data: own } = await must(finance.client.rpc("create_advertiser", { ...details({ p_business_name: "My own shop" }), ...consent }));
  await must(staff.client.rpc("decide_verification", { p_case_id: await openCase({ advertiser: own! }), p_approve: true }));
  const office = await (await browser.newContext({ viewport: page.viewportSize() })).newPage();
  await signIn(office, finance.email);
  await expect(office).toHaveURL(/advertiser/);
  await office.goto("/admin/money");
  await expect(office.getByText("The ledger adds up")).toBeVisible();
  await office.getByRole("link", { name: "Top-ups", exact: true }).click();
  await office.getByRole("link", { name: "Add a top-up" }).click();
  await expect(office.getByText("You cannot add money to My own shop")).toBeVisible();
  await office.getByRole("button", { name: "Continue" }).click();
  await expect(office.getByText("Choose the business.")).toBeVisible();
  const reference = `FT-${business.advertiserId}`;
  await office.getByLabel("Business", { exact: true }).selectOption(business.advertiserId);
  await office.getByLabel("Amount that arrived, in naira").fill("₦250,000");
  await office.getByLabel("Bank reference").fill(reference);
  await shot(office, "12-add-top-up");
  await noSidewaysScroll(office);
  await office.getByRole("button", { name: "Continue" }).click();
  await expect(office.getByRole("heading", { name: `Add ₦250,000 to ${name}?` })).toBeVisible();
  await shot(office, "12-check-top-up");
  await noSidewaysScroll(office);
  await office.getByRole("button", { name: "Add ₦250,000" }).click();
  await expect(office.getByText("They have been told.")).toBeVisible();

  await page.goto("/advertiser/balance");
  await expect(page.getByText("Added", { exact: true })).toBeVisible();
  await expect(page.getByRole("banner").getByRole("link", { name: "Balance: ₦250,000 ready to spend" })).toBeVisible();
  await expect(page.getByText("₦250,000", { exact: true }).first()).toBeVisible();
  await shot(page, "13-balance");

  // One zero too many: undo it, then add the right amount from the same transfer.
  await office.getByLabel("Reason").fill("One zero too many");
  await shot(office, "14-added");
  await office.getByRole("button", { name: "Undo this top-up" }).click();
  await expect(office.getByText("The money is out of their balance")).toBeVisible();
  // Moving to another page is enough for the header to catch up, on the notifications page too.
  await page.getByRole("link", { name: "Campaigns" }).click();
  await expect(page.getByRole("banner").getByRole("link", { name: "Balance: ₦0 ready to spend" })).toBeVisible();
  await page.goto("/notifications");
  await expect(page.getByRole("banner").getByRole("link", { name: "Balance: ₦0 ready to spend" })).toBeVisible();
  await page.goto("/advertiser/balance");
  await noSidewaysScroll(office);
  const again = new URLSearchParams({ business: business.advertiserId, amount: "250000", reference });
  await office.goto(`/admin/topups/new/check?${again}`);
  await office.getByRole("link", { name: "Change something" }).click();
  await expect(office.getByLabel("Bank reference")).toHaveValue(reference);
  await office.getByLabel("Amount that arrived, in naira").fill("25,000");
  await office.getByRole("button", { name: "Continue" }).click();
  await office.getByRole("button", { name: "Add ₦25,000" }).click();
  await expect(office.getByText("They have been told.")).toBeVisible();

  await page.reload();
  await expect(page.getByText("Taken back", { exact: true })).toBeVisible();
  await expect(page.getByText("One zero too many")).toBeVisible();
  await expect(page.getByText("₦25,000", { exact: true }).first()).toBeVisible();
  await noSidewaysScroll(page);
});

test("a request from before is still confirmed, and finance is warned not to add it twice", async ({ page }) => {
  const business = await verifiedAdvertiser(await createStaff("operations"));
  const { data: id } = await must(business.client.rpc("start_funding", { p_advertiser_id: business.advertiserId, p_amount: 5000, p_key: randomUUID() }));
  await must(business.client.rpc("mark_funding_sent", { p_funding_id: id! }));
  const finance = await createStaff("finance");
  await signIn(page, finance.email);
  await openAdmin(page, "Money");
  await page.goto(`/admin/topups/new/check?${new URLSearchParams({ business: business.advertiserId, amount: "5000", reference: "FT-1234" })}`);
  await expect(page.getByText("They also have an open request")).toBeVisible();
  await page.getByRole("link", { name: /^₦5,000, PN-/ }).click();
  await page.getByLabel("Amount that arrived, in naira").fill("5,000");
  await page.getByLabel("Bank reference").fill(`FT-${business.advertiserId}`);
  await page.getByRole("button", { name: "Confirm and add to balance" }).click();
  await expect(page.getByText("The money is in their balance")).toBeVisible();
});

test("a business short of money asks for a top-up on WhatsApp", async ({ page }) => {
  const business = await verifiedAdvertiser(await createStaff("operations"), 100);
  await rename(business.advertiserId, "Mama & Sons #1");
  const id = await draftCampaign(business);
  await signIn(page, business.email);
  await expect(page).toHaveURL(/advertiser/);
  await page.goto(`/advertiser/campaigns/${id}`);
  await expect(page.getByText("Your balance is ₦3,800 short")).toBeVisible();
  const link = page.getByRole("link", { name: "Top up on WhatsApp" });
  const chat = new URL((await link.getAttribute("href"))!);
  expect(chat.origin + chat.pathname).toBe("https://wa.me/2348000000000");
  expect(chat.searchParams.get("text")).toBe('Hello, please top up Mama & Sons #1 on Private Network with ₦3,800 for my campaign "December jollof".');
  await shot(page, "15-short");
  await noSidewaysScroll(page);
  await page.getByRole("link", { name: "see our bank details" }).click();
  await expect(page.getByText("0000000000")).toBeVisible();
});

test("an administrator sets the account businesses pay into", async ({ page }) => {
  const admin = await createStaff("administrator");
  await signIn(page, admin.email);
  await openAdmin(page, "Settings");
  // The same values as the seed, so other tests are not disturbed.
  await expect(page.getByLabel("Bank", { exact: true })).toHaveValue("Test Bank");
  await expect(page.getByLabel("Account number")).toHaveValue("0000000000");
  await page.getByLabel("Account number").fill("12");
  await page.getByRole("button", { name: "Save account" }).click();
  await expect(page.getByText("Enter the 10-digit account number.")).toBeVisible();
  await page.getByLabel("Account number").fill("0000000000");
  await page.getByRole("button", { name: "Save account" }).click();
  await expect(page.getByText("Saved.")).toBeVisible();
  await expect(page.getByLabel("WhatsApp number")).toHaveValue("+2348000000000");
  await page.getByLabel("WhatsApp number").fill("0800");
  await page.getByRole("button", { name: "Save number" }).click();
  await expect(page.getByText("Enter a WhatsApp number, like 0803 123 4567.")).toBeVisible();
  await page.getByLabel("WhatsApp number").fill("0800 000 0000");
  await noSidewaysScroll(page);
});
