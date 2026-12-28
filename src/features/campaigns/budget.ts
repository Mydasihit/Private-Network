/** What a budget pays for. Everything is worked out in kobo, so it matches the database to the last digit. */
const kobo = (naira: number) => Math.round(naira * 100);

/** The pay plus our fee, in naira. */
export const priceOf = (pay: number, feeRate: number) => (kobo(pay) + Math.round((kobo(pay) * Math.round(feeRate * 10000)) / 10000)) / 100;

export type Line = {
  /** What the running campaign has now. */
  pay: number | null; count: number | null; budget: number;
  /** Already promised or paid, which keeps the price it was agreed at. */
  done: number; used: number;
};

/** How many posts or clicks a budget pays for, counting what is already promised. Only whole ones. */
export function countFor(budget: number, pay: number, feeRate: number, now?: Line) {
  if (now?.count && budget === now.budget && pay === now.pay) return now.count; // untouched
  const free = kobo(budget) - kobo(now?.used ?? 0);
  return free < 0 ? -1 : (now?.done ?? 0) + Math.floor(free / kobo(priceOf(pay, feeRate)));
}

export const costOf = (count: number, pay: number, feeRate: number, now?: Line) =>
  (kobo(now?.used ?? 0) + Math.max(0, count - (now?.done ?? 0)) * kobo(priceOf(pay, feeRate))) / 100;

export type ContentType = "image" | "video" | "carousel";
export const CONTENT_TYPES: Record<ContentType, string> = { image: "a single image", video: "a video", carousel: "a carousel" };

/** Decides which suggested amounts fit. The first file is what people see first. */
export const contentType = (c: { content_format: string; files: { video: boolean }[] }): ContentType =>
  c.content_format === "carousel" ? "carousel" : c.files[0]?.video ? "video" : "image";

type Summary = { reward: number; placements: number; click_pay: number; clicks: number };
type Running = { taken: number; posts_used: number; posts_budget: number; clicks_counted: number; clicks_used: number; clicks_budget: number } | null;

/** What a running campaign has now, for posts and for clicks. Empty before it is approved. */
export const budgetLines = (s: Summary, r: Running): { posts?: Line; clicks?: Line } => (r ? {
  posts: { pay: s.reward, count: s.placements, budget: r.posts_budget, done: r.taken, used: r.posts_used },
  clicks: { pay: s.click_pay, count: s.clicks, budget: r.clicks_budget, done: r.clicks_counted, used: r.clicks_used },
} : {});
