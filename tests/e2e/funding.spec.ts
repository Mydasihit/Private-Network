import { expect, test } from "@playwright/test";
import { createAdvertiser, createStaff, must, openCase } from "../support";
import { noSidewaysScroll, shot, signIn } from "./helpers";

test("a business tops up by bank transfer, and finance confirms it", async ({ page, browser }) => {
  const business = await createAdvertiser("topup");
  await signIn(page, business.email);
  await page.getByRole("link", { name: "Balance" }).click();
  await expect(page.getByText("You can top up once your business is verified.")).toBeVisible();

  const staff = await createStaff("operations");
  await must(staff.client.rpc("decide_verification", { p_case_id: await openCase({ advertiser: business.advertiserId }), p_approve: true }));
  await page.reload();
  const amount = page.getByRole("textbox", { name: "Amount in naira" });
  await amount.fill("lots");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("Enter an amount in naira, like 25,000.")).toBeVisible();
  await amount.fill("₦25,000.50");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "Send ₦25,000.50" })).toBeVisible();
  await expect(page.getByText("0000000000")).toBeVisible();
  const reference = (await page.getByText(/^PN-[A-Z2-9]{8}$/).textContent())!;
  await shot(page, "11-top-up");
  await noSidewaysScroll(page);
  await page.getByRole("button", { name: "I have sent the money" }).click();
  await expect(page.getByText("We are looking for your transfer")).toBeVisible();
  await expect(page.getByText("Waiting to be confirmed")).toBeVisible();

  const finance = await createStaff("finance");
  const office = await (await browser.newContext()).newPage();
  await signIn(office, finance.email);
  await expect(office.getByRole("heading", { name: "Money", exact: true })).toBeVisible();
  await expect(office.getByText("The ledger adds up")).toBeVisible();
  await office.getByRole("link", { name: "Top-ups", exact: true }).click();
  await office.getByRole("link", { name: new RegExp(reference) }).click();
  await office.getByLabel("Amount that arrived, in naira").fill("25,000");
  await office.getByLabel("Bank reference").fill(`FT-${business.advertiserId}`);
  await office.getByRole("button", { name: "Confirm and add to balance" }).click();
  await expect(office.getByText("Say why a different amount arrived")).toBeVisible();
  await office.getByLabel(/Why the amount differs/).fill("Bank charge of 50 kobo");
  await shot(office, "12-confirm-top-up");
  await noSidewaysScroll(office);
  await office.getByRole("button", { name: "Confirm and add to balance" }).click();
  await expect(office.getByText("The money is in their balance")).toBeVisible();

  await page.goto("/advertiser/balance");
  await expect(page.getByText("Added", { exact: true })).toBeVisible();
  await expect(page.getByText("₦25,000", { exact: true }).first()).toBeVisible();
  await shot(page, "13-balance");

  // A second top-up is a new request, and can be cancelled before paying.
  await amount.fill("900");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "Send ₦900" })).toBeVisible();
  await page.getByRole("button", { name: "Cancel this top-up" }).click();
  await expect(page.getByText("Cancelled", { exact: true })).toBeVisible();
  await noSidewaysScroll(page);
});

test("an administrator sets the account businesses pay into", async ({ page }) => {
  const admin = await createStaff("administrator");
  await signIn(page, admin.email);
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  // The same values as the seed, so other tests are not disturbed.
  await expect(page.getByLabel("Bank", { exact: true })).toHaveValue("Test Bank");
  await expect(page.getByLabel("Account number")).toHaveValue("0000000000");
  await page.getByLabel("Account number").fill("12");
  await page.getByRole("button", { name: "Save account" }).click();
  await expect(page.getByText("Enter the 10-digit account number.")).toBeVisible();
  await page.getByLabel("Account number").fill("0000000000");
  await page.getByRole("button", { name: "Save account" }).click();
  await expect(page.getByText("Saved.")).toBeVisible();
  await noSidewaysScroll(page);
});
