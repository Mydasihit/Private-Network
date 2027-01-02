import { expect, test } from "@playwright/test";

// What search engines, AI assistants and WhatsApp link previews read. It must be in the HTML before any script runs.
for (const path of ["/", "/get-paid-to-share", "/whatsapp-status-advertising"]) {
  test(`${path} tells crawlers what it is`, async ({ request }) => {
    const html = await (await request.get(path)).text();
    expect(html.match(/<h1/g)).toHaveLength(1);
    for (const tag of ['rel="canonical"', 'name="description"', 'property="og:image"', "application/ld+json"]) expect(html).toContain(tag);
    expect(html).toContain("WhatsApp Status");
  });
}

test("the files crawlers ask for exist, and drafts and sign-in stay out of search", async ({ request }) => {
  for (const path of ["/robots.txt", "/sitemap.xml", "/llms.txt", "/manifest.webmanifest", "/share.jpg"]) expect((await request.get(path)).status(), path).toBe(200);
  for (const path of ["/terms", "/privacy", "/sign-in"]) expect(await (await request.get(path)).text(), path).toContain("noindex");
});
