import { expect, test } from "@playwright/test";
import { createStaff, must, runningCampaign, submittedPlacement, verifiedPublisher } from "../support";
import { noSidewaysScroll, shot, signIn } from "./helpers";

test("a publisher withdraws, a failed payout comes back, and a wrong rejection is put right", async ({ page, browser }) => {
  test.setTimeout(120_000);
  const [staff, finance] = [await createStaff("operations"), await createStaff("finance")];
  const person = await verifiedPublisher(staff);
  const review = async (decision: "approved" | "rejected") => {
    const { opportunity } = await runningCampaign(staff, 2);
    const id = await submittedPlacement(person, opportunity);
    await must(staff.client.rpc("review_placement", { p_placement_id: id, p_decision: decision, p_note: "The link is missing" }));
    return id;
  };
  for (let i = 0; i < 4; i++) await review("approved");
  const rejected = await review("rejected");

  await signIn(page, person.email);
  await page.getByRole("link", { name: "Earnings", exact: true }).click();
  await expect(page.getByText("₦1,200").first()).toBeVisible();
  await page.getByRole("link", { name: "Add bank account" }).click();
  await page.getByLabel("Bank", { exact: true }).selectOption("GTBank");
  await page.getByLabel("Account number").fill("0123456789");
  await page.getByLabel("Name on the account").fill("Bola Ade");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("The account must be in your own name")).toBeVisible();
  await page.getByLabel("Name on the account").fill("OBI ADA CHIOMA");
  await noSidewaysScroll(page);
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Paid to GTBank, ending 6789")).toBeVisible();
  await page.getByLabel("Amount in naira").fill("1,100");
  await page.getByRole("button", { name: "Ask to be paid" }).click();
  await expect(page.getByText("Requested", { exact: true })).toBeVisible();
  await expect(page.getByText("₦100").first()).toBeVisible();
  await shot(page, "22-withdraw");
  await noSidewaysScroll(page);

  const office = await (await browser.newContext()).newPage();
  await signIn(office, finance.email);
  await expect(office.getByRole("heading", { name: "Money", exact: true })).toBeVisible();
  await expect(office.getByText("The ledger adds up")).toBeVisible();
  await expect(office.getByText(/Agrees, /)).toHaveCount(4);
  await shot(office, "23-money");
  await noSidewaysScroll(office);
  const reference = `FT${Date.now()}`;
  const settle = async (sent: boolean) => {
    // The alert opens the request.
    await office.goto("/notifications");
    await office.getByRole("link", { name: /Withdrawal to pay: ₦1,100/ }).first().click();
    await office.getByRole("button", { name: "Start paying ₦1,100" }).click();
    await expect(office.getByText("0123456789")).toBeVisible();
    await shot(office, "24-payout");
    await noSidewaysScroll(office);
    if (sent) {
      await office.getByLabel("Bank reference").fill(reference);
      await office.getByRole("button", { name: "Record as paid" }).click();
    } else {
      await office.getByLabel("Reason").fill("Your bank refused it.");
      await office.getByRole("button", { name: "Return to their earnings" }).click();
    }
    await expect(office.getByRole("heading", { name: "Withdrawals" })).toBeVisible();
  };
  await settle(false);
  await page.goto("/publisher/earnings");
  await expect(page.getByText("Did not go through")).toBeVisible();
  await expect(page.getByText("₦1,200").first()).toBeVisible();
  await page.getByLabel("Amount in naira").fill("1100");
  await page.getByRole("button", { name: "Ask to be paid" }).click();
  await expect(page.getByText("We have your request")).toBeVisible();
  await settle(true);
  await page.goto("/publisher/earnings");
  await expect(page.getByText("Paid", { exact: true })).toBeVisible();
  await expect(page.getByText(reference)).toBeVisible();
  await shot(page, "21-paid");
  await noSidewaysScroll(page);

  await page.goto(`/publisher/posts/${rejected}`);
  await page.getByText("I think this is wrong").click();
  await page.getByLabel("What did we get wrong?").fill("The link is in the caption, below the fold.");
  await page.getByRole("button", { name: "Ask for another look" }).click();
  await expect(page.getByText("We are looking at it again")).toBeVisible();
  const desk = await (await browser.newContext()).newPage();
  await signIn(desk, staff.email);
  await desk.getByRole("link", { name: "Disputes" }).click();
  await desk.getByRole("link", { name: /below the fold/ }).first().click();
  await desk.getByLabel("Explain").first().fill("You are right. The link is there.");
  await shot(desk, "25-dispute");
  await noSidewaysScroll(desk);
  await desk.getByRole("button", { name: "Agree and pay ₦300" }).click();
  await expect(desk.getByRole("heading", { name: "Settled" })).toBeVisible();
  await page.reload();
  await expect(page.getByText("You are right. The link is there.")).toBeVisible();
  await expect(page.getByText("₦300 added to your earnings")).toBeVisible();
});
