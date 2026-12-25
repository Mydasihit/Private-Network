import { expect, test } from "@playwright/test";
import { createAdvertiser, createStaff, must, openCase } from "../support";
import { noSidewaysScroll, shot, signIn } from "./helpers";

test("a business adds test money once verified, and finance sees it", async ({ page, browser }) => {
  const business = await createAdvertiser("wallet");
  await signIn(page, business.email);
  await page.getByRole("link", { name: "Wallet" }).click();
  await expect(page.getByText("You can add money once your business is verified.")).toBeVisible();

  const staff = await createStaff("operations");
  await must(staff.client.rpc("decide_verification", { p_case_id: await openCase({ advertiser: business.advertiserId }), p_approve: true }));
  await page.reload();
  const amount = page.getByRole("textbox", { name: "Amount in naira" });
  await amount.fill("lots");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("Enter an amount in naira, like 25,000.")).toBeVisible();
  await amount.fill("₦25,000.50");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "Pay ₦25,000.50" })).toBeVisible();
  await expect(page.getByText("This is a test payment")).toBeVisible();
  await page.getByRole("button", { name: "Pretend it worked" }).click();
  await expect(page.getByText("₦25,000.50", { exact: true }).first()).toBeVisible();

  // A second payment with another amount is a new request, not a repeat of the first.
  await amount.fill("900");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "Pay ₦900" })).toBeVisible();
  await page.getByRole("button", { name: "Pretend it failed" }).click();
  await expect(page.getByText("Failed", { exact: true })).toBeVisible();
  await expect(page.getByText("₦25,000.50", { exact: true }).first()).toBeVisible();
  await shot(page, "11-wallet");
  await noSidewaysScroll(page);

  const finance = await createStaff("finance");
  const office = await (await browser.newContext()).newPage();
  await signIn(office, finance.email);
  await expect(office.getByRole("heading", { name: "Money", exact: true })).toBeVisible();
  await expect(office.getByText("The ledger adds up")).toBeVisible();
  await shot(office, "12-money");
  await noSidewaysScroll(office);
});
