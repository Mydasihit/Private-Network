import { expect, test, type Page } from "@playwright/test";
import { createStaff, MAIL_URL, PASSWORD, pool, uniqueEmail, uniquePhone } from "../support";

test.afterAll(() => pool.end());

const shot = (page: Page, name: string) =>
  process.env.SHOTS ? page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true }) : undefined;

async function emailedCode(email: string) {
  let code = "";
  await expect(async () => {
    const list = await (await fetch(`${MAIL_URL}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`)).json();
    const mail = await (await fetch(`${MAIL_URL}/api/v1/message/${list.messages[0].ID}`)).json();
    code = /\b(\d{6})\b/.exec(mail.Text)![1];
  }).toPass({ timeout: 10_000 });
  return code;
}

async function signUp(page: Page, name: string, email: string) {
  await page.goto("/sign-up");
  await page.getByLabel("Full name").fill(name);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  await page.getByLabel("Code").fill(await emailedCode(email));
  await page.getByRole("button", { name: "Confirm email" }).click();
  await expect(page.getByRole("heading", { name: "What would you like to do first?" })).toBeVisible();
}

async function signIn(page: Page, email: string, password = PASSWORD) {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

const noSidewaysScroll = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), page.url()).toBe(true);

test("a publisher signs up, completes a profile, is rejected, fixes it and is verified", async ({ page, browser }) => {
  test.setTimeout(90_000);
  const email = uniqueEmail("e2e");
  const name = `Ada ${email.slice(4, 12)}`;
  await page.goto("/");
  await shot(page, "1-home");
  await noSidewaysScroll(page);
  await signUp(page, name, email);
  await shot(page, "2-start");

  await page.getByRole("button", { name: "Become a publisher" }).click();
  await expect(page.getByText("Accept the terms to continue.")).toBeVisible();
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Become a publisher" }).click();
  await expect(page.getByRole("heading", { name: "Ada" })).toBeVisible();
  await shot(page, "3-publisher-new");
  await noSidewaysScroll(page);

  await page.getByRole("link", { name: /About you/ }).click();
  await page.getByLabel("Phone number").fill("12");
  await page.getByLabel("City or town").fill("Yaba");
  await page.getByLabel("State").selectOption("Lagos");
  await page.getByText("Food", { exact: true }).click();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Enter a phone number, like 0803 123 4567.")).toBeVisible();
  await expect(page.getByLabel("Phone number")).toBeFocused();
  await shot(page, "4-details-errors");
  await noSidewaysScroll(page);
  // Answers survive the error.
  await expect(page.getByLabel("City or town")).toHaveValue("Yaba");
  await expect(page.getByLabel("State")).toHaveValue("Lagos");
  await expect(page.getByRole("checkbox", { name: "Food" })).toBeChecked();
  await page.getByLabel("Phone number").fill(uniquePhone().replace("+234", "0"));
  await page.getByLabel("Date of birth").fill("1998-04-12");
  await page.getByLabel("What you do").fill("Teacher");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Saved.")).toBeVisible();

  await page.getByRole("link", { name: /Your audience/ }).click();
  await page.getByLabel("How many people can see your posts?").fill("1,200");
  await page.getByText("25-34", { exact: true }).click();
  await page.locator("label").filter({ hasText: /^Lagos$/ }).click();
  await shot(page, "5-audience");
  await noSidewaysScroll(page);
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Saved.")).toBeVisible();

  await page.getByRole("link", { name: /Social accounts/ }).click();
  await page.getByLabel("Username or WhatsApp number").fill("0803 123 4567");
  await page.getByRole("button", { name: "Save account" }).click();
  await expect(page.getByText("+2348031234567")).toBeVisible();
  await page.getByRole("link", { name: "Back to profile" }).click();
  await page.getByRole("button", { name: "Send for review" }).click();
  await expect(page.getByText("We are reviewing your details")).toBeVisible();
  await shot(page, "6-in-review");

  const staff = await createStaff("operations");
  const office = await (await browser.newContext()).newPage();
  await signIn(office, staff.email);
  await expect(office.getByRole("heading", { name: "Reviews" })).toBeVisible();
  await shot(office, "7-admin-queue");
  const { rows } = await pool.query(
    "select c.id from verification_cases c join profiles p on p.id = c.user_id where p.full_name = $1", [name]);
  await office.goto(`/admin/cases/${rows[0].id}`);
  await expect(office.getByText("1,200")).toBeVisible();
  await office.getByRole("button", { name: "Reject" }).click();
  await expect(office.getByText("Give a reason so they know what to fix.")).toBeVisible();
  await office.getByLabel("Reason").first().fill("Use your full legal name");
  await shot(office, "8-admin-case");
  await noSidewaysScroll(office);
  await office.getByRole("button", { name: "Reject" }).click();
  await expect(office.getByText("Rejected. They have been told.")).toBeVisible();

  await page.reload();
  await expect(page.getByText("Use your full legal name")).toBeVisible();
  await shot(page, "9-rejected");
  await page.getByRole("button", { name: "Send for review" }).click();
  await expect(page.getByText("We are reviewing your details")).toBeVisible();
  const second = await pool.query(
    "select id from verification_cases where user_id = (select id from profiles where full_name = $1) and case_status = 'open'", [name]);
  await office.goto(`/admin/cases/${second.rows[0].id}`);
  await office.getByRole("button", { name: "Approve" }).click();
  await expect(office.getByText("Approved. They have been told.")).toBeVisible();
  await page.reload();
  await expect(page.getByText("You are verified")).toBeVisible();
});

test("an advertiser adds a business and can also become a publisher", async ({ page }) => {
  await signUp(page, "Tunde Bello", uniqueEmail("biz"));
  await page.getByRole("link", { name: "Add your business" }).click();
  await page.getByLabel("Business name").fill("Mama Tee Foods");
  await page.getByLabel("Industry").selectOption("Food and drink");
  await page.getByLabel("State").selectOption("Oyo");
  await page.getByLabel("City or town").fill("Ibadan");
  await page.getByLabel("Website").fill("mamatee.example");
  await page.getByRole("button", { name: "Send for review" }).click();
  await expect(page.getByText("Accept the terms to continue.")).toBeVisible();
  await expect(page.getByLabel("Industry")).toHaveValue("Food and drink");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Send for review" }).click();
  await expect(page.getByRole("heading", { name: "Mama Tee Foods" })).toBeVisible();
  await expect(page.getByText("https://mamatee.example")).toBeVisible();
  await expect(page.getByRole("link", { name: "Business", exact: true })).toBeVisible();
  await shot(page, "10-business");
  await noSidewaysScroll(page);
  await page.getByRole("link", { name: "Become a publisher" }).click();
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Become a publisher" }).click();
  await expect(page.getByRole("heading", { name: "Tunde" })).toBeVisible();
});

test("private pages are closed to people without access", async ({ page }) => {
  for (const path of ["/publisher", "/publisher/details", "/advertiser", "/admin", "/admin/team", "/start"]) {
    await page.goto(path);
    await expect(page, path).toHaveURL(/\/sign-in$/);
  }
  await signUp(page, "No Access", uniqueEmail("none"));
  for (const path of ["/admin", "/admin/team", `/admin/cases/${crypto.randomUUID()}`]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { name: "What would you like to do first?" }), path).toBeVisible();
  }
});

test("a password can be reset with an emailed code", async ({ page }) => {
  const staff = await createStaff("administrator");
  await signIn(page, staff.email, "wrong password");
  await expect(page.getByText("That email and password do not match.")).toBeVisible();
  await page.getByRole("link", { name: "Forgot your password?" }).click();
  await page.getByRole("textbox", { name: "Email" }).fill(staff.email);
  await page.getByRole("button", { name: "Send code" }).click();
  await page.getByRole("textbox", { name: "Code" }).fill(await emailedCode(staff.email));
  await page.getByLabel("New password").fill("a brand new pass 7");
  await page.getByRole("button", { name: "Save password" }).click();
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();
  await signIn(page, staff.email, "a brand new pass 7");
  await page.getByRole("link", { name: "Team" }).click();
  await expect(page.getByText(staff.email)).toBeVisible();
  await noSidewaysScroll(page);
});
