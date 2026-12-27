// Redraws the ten pictures in public/story that stand in for the 3D scene. Run after changing the scene:
//   npm run build && npm start, then in another window: node scripts/story-stills.mjs
import { writeFile } from "node:fs/promises";
import { chromium } from "@playwright/test";

const address = process.argv[2] ?? "http://localhost:3000";
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
await Promise.all([["wide", 1440, 900, 1.2], ["tall", 390, 844, 2]].map(async ([name, width, height, deviceScaleFactor]) => {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor });
  await page.goto(address);
  await page.waitForSelector("[data-live]", { state: "attached" });
  // Only the scene, on nothing. The last picture keeps the button, which belongs to it.
  await page.addStyleTag({ content: `
    html, body, .story, .story-view { background: none !important; }
    .story-night, .story-dawn, .story-header, .story-words, .story-still { display: none !important; }
    .story-button { visibility: hidden; } .story[data-dawn] .story-button { visibility: visible; }` });
  for (let i = 0; i < 5; i++) {
    await page.evaluate((at) => {
      const story = document.querySelector(".story");
      scrollTo(0, at * (story.offsetHeight - document.querySelector(".story-view").offsetHeight));
    }, i / 4);
    await page.waitForTimeout(2500);
    // The last one on a phone is taller, because the button sits below the square.
    const clip = await page.evaluate((long) => {
      const { x, y, width: w, height: h } = document.querySelector(".story-frame").getBoundingClientRect();
      return { x, y, width: w, height: long ? innerHeight - y : h };
    }, name === "tall" && i === 4);
    const png = await page.screenshot({ clip, omitBackground: true });
    const webp = await page.evaluate(async ([source, quality]) => {
      const image = new Image();
      image.src = source;
      await image.decode();
      const canvas = Object.assign(document.createElement("canvas"), { width: image.width, height: image.height });
      canvas.getContext("2d").drawImage(image, 0, 0);
      return canvas.toDataURL("image/webp", quality);
    }, [`data:image/png;base64,${png.toString("base64")}`, i === 2 ? 0.5 : 0.74]);
    await writeFile(new URL(`../public/story/${name}-${i}.webp`, import.meta.url), Buffer.from(webp.split(",")[1], "base64"));
  }
}));
await browser.close();
