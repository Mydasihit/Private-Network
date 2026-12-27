import { expect, it } from "vitest";
import { isAutomatic } from "./visitors";

const check = (agent: string, extra: Record<string, string> = {}) => isAutomatic(new Headers({ "user-agent": agent, ...extra }));
const PHONE = "Mozilla/5.0 (Linux; Android 13; TECNO KI5q) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36";

it("counts people and not previews, crawlers or prefetches", () => {
  expect(check(PHONE)).toBe(false);
  expect(check("Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1")).toBe(false);
  for (const agent of ["WhatsApp/2.24.8.78 A", "facebookexternalhit/1.1", "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)", "curl/8.5.0", ""]) {
    expect(check(agent), agent).toBe(true);
  }
  expect(check(PHONE, { "sec-purpose": "prefetch;prerender" })).toBe(true);
});
