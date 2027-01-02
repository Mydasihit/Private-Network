import { expect, test } from "@playwright/test";
import { createPerson, createStaff, PASSWORD, pool, type Person } from "../support";

async function signIn(page: import("@playwright/test").Page, person: Person) {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(person.email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((url) => url.pathname !== "/sign-in");
}
const choices = async (p: Person) => (await pool.query("select email_opportunities, email_updates from profiles where id = $1", [p.id])).rows[0];

test("a link in an email stops those emails without signing in, and Notifications turns them on again", async ({ page, request }) => {
  const person = await createPerson("reader");
  const { rows } = await pool.query("insert into private.email_tokens (user_id) values ($1) returning token", [person.id]);
  const link = `person=${rows[0].token}&kind=updates`;

  await page.goto(`/email/unsubscribe?${link}`); // Opening it only asks.
  await expect(page.getByRole("heading", { name: "Stop emails about your posts and campaigns?" })).toBeVisible();
  expect((await choices(person)).email_updates).toBe(true);
  await page.getByRole("button", { name: "Stop these emails" }).click();
  await expect(page.getByRole("heading", { name: "Done" })).toBeVisible();
  expect(await choices(person)).toEqual({ email_opportunities: true, email_updates: false });

  await signIn(page, person);
  await page.goto("/notifications");
  await page.getByLabel("My posts and campaigns, with reminders").check();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Saved.")).toBeVisible();
  expect(await choices(person)).toEqual({ email_opportunities: true, email_updates: true });

  expect((await request.post(`/email/unsubscribe?${link}`)).status()).toBe(200);
  expect((await choices(person)).email_updates).toBe(false);
  expect((await request.post("/email/unsubscribe?person=nobody&kind=updates")).status()).toBe(400);
});

test("an administrator sees how emails are doing and sends a test", async ({ page }) => {
  const admin = await createStaff("administrator");
  await signIn(page, admin);
  await page.goto("/admin/settings");
  await page.getByRole("button", { name: "Send me a test email" }).click();
  await expect(page.getByText("A test is on its way")).toBeVisible();
  expect((await pool.query("select title from private.emails where user_id = $1 and email_type = 'account'", [admin.id])).rows).toEqual([{ title: "Emails are working" }]);
});
