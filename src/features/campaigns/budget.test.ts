import { describe, expect, it } from "vitest";
import { contentType, costOf, countFor, priceOf } from "./budget";

describe("what a budget pays for", () => {
  it("adds the fee, rounding half a kobo up like the database", () => {
    expect(priceOf(300, 0.3)).toBe(390);
    expect(priceOf(10.05, 0.3)).toBe(13.07); // 3.015 becomes 3.02
    expect(priceOf(0.35, 0.3)).toBe(0.46);
  });
  it("counts only whole posts, and costs only those", () => {
    expect(countFor(19500, 300, 0.3)).toBe(50);
    expect(countFor(20000, 300, 0.3)).toBe(51);
    expect(costOf(51, 300, 0.3)).toBe(19890);
    expect(countFor(389.99, 300, 0.3)).toBe(0);
  });
  it("keeps what was promised at its old price", () => {
    const now = { pay: 300, count: 10, budget: 3900, done: 2, used: 780 };
    expect(countFor(3900, 300, 0.3, now)).toBe(10);
    expect(countFor(4100, 500, 0.3, now)).toBe(7);
    expect(costOf(7, 500, 0.3, now)).toBe(4030);
    expect(countFor(700, 300, 0.3, now)).toBe(-1);
    // Someone gave up a cheaper place, so the money no longer divides evenly. Nothing was touched, so nothing changes.
    expect(countFor(5980, 500, 0.3, { pay: 500, count: 10, budget: 5980, done: 1, used: 390 })).toBe(10);
  });
  it("knows the type from the format and the first file", () => {
    const files = [{ video: true }, { video: false }];
    expect(contentType({ content_format: "carousel", files })).toBe("carousel");
    expect(contentType({ content_format: "choose_one", files })).toBe("video");
    expect(contentType({ content_format: "choose_one", files: [] })).toBe("image");
  });
});
