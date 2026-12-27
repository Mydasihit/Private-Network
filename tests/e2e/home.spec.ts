import { expect, test } from "@playwright/test";
import { noSidewaysScroll } from "./helpers";

const lastStage = () => {
  const story = document.querySelector<HTMLElement>(".story")!;
  scrollTo(0, story.offsetHeight - document.querySelector<HTMLElement>(".story-view")!.offsetHeight);
};

for (const [name, viewport] of [["phone", { width: 390, height: 844 }], ["small phone", { width: 360, height: 600 }], ["desktop", { width: 1440, height: 900 }]] as const) {
  test(`the home page story ends on the sign-up button, ${name}`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("response", (response) => { if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`); });
    await page.setViewportSize(viewport);
    await page.goto("/");
    const button = page.getByRole("link", { name: "Create an account" });
    await expect(page.getByRole("heading", { level: 1 })).toBeInViewport({ ratio: 0.99 });
    await expect(button).toBeInViewport({ ratio: 0.99 });
    const start = (await button.boundingBox())!;

    await page.evaluate(lastStage);
    await expect(page.getByRole("heading", { name: "Start with the people you already know" })).toHaveCSS("color", "rgb(20, 16, 31)");
    await expect(page.locator(".story-stage").last().locator(".story-words")).toHaveCSS("opacity", "1");
    await expect(button).toBeInViewport({ ratio: 0.99 });
    // It has moved onto the phone, clear of the words, and is still big enough to press.
    const end = (await button.boundingBox())!;
    const words = (await page.locator(".story-stage").last().locator(".story-words").boundingBox())!;
    expect(Math.abs(end.y - start.y) + Math.abs(end.x - start.x)).toBeGreaterThan(20);
    expect(end.height).toBeGreaterThanOrEqual(36);
    if (viewport.width < 900) expect(end.y).toBeGreaterThan(words.y + words.height);
    else expect(end.x).toBeGreaterThan(words.x + words.width);
    await noSidewaysScroll(page);
    await button.click();
    await expect(page).toHaveURL(/\/sign-up$/);
    expect(errors).toEqual([]);
  });
}

test("with reduced motion, the story is a plain page and every link works", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  for (const title of ["Your Status is worth something", "Pick what fits", "Share it yourself", "Send proof, get paid", "Start with the people you already know"]) {
    const heading = page.getByRole("heading", { name: title });
    await heading.scrollIntoViewIfNeeded();
    await expect(heading).toBeInViewport();
    await expect(page.getByRole("link", { name: "Create an account" })).toBeInViewport();
  }
  await expect(page.locator(".story canvas")).toBeHidden();
  await noSidewaysScroll(page);
  await page.getByRole("link", { name: "For business" }).click();
  await expect(page.getByRole("heading", { name: "Have a business?" })).toBeInViewport();
  await page.getByRole("link", { name: "Set up your business" }).click();
  await expect(page).toHaveURL(/\/sign-up$/);
});
