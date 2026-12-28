import type { Tone } from "@/components/ui";

export type Opportunity = {
  id: string; name: string; business: string; description: string | null; reward: number;
  /** What each click also earns, how many can count on one post and how many the budget has left. Null when only the post is paid. */
  clicks: { pay: number; limit: number; left: number } | null;
  /** What the person can choose from, or posts all of when it is a carousel. The first one is the cover. */
  files: { id: string; url: string | null; video: boolean }[]; carousel: boolean; caption: string; callToAction: string | null; instructions: string | null; destination: string;
  ends: string; placesLeft: number; available: boolean; reasons: string[]; saved: boolean; declined: boolean; placementId: string | null;
  /** The person's own post, once they have accepted. */
  post: { placement_status: string; can_resubmit: boolean; agreed_reward: number; agreed_click_reward: number | null; click_limit: number | null } | null;
  city: string | null; verified: boolean; great: boolean; audience: string[];
  /** Null when the person has not described their audience. */
  match: number | null; block: "location" | "own_business" | "removed" | null; missing: string[]; needs: string[];
};

/** What was agreed when the person accepted. Later campaign edits do not change it. */
export type Agreed = {
  name: string; business_name: string; caption: string; call_to_action: string | null; instructions: string | null;
  asset_type: string; storage_path: string; destination_url: string;
  /** Everything in a carousel, in order. Missing on a single image or video. */
  files?: { id: string; type: string; path: string }[];
};

/** The post and its clicks in one figure. It is a most, not a promise, when clicks are paid. */
export function mostToEarn({ reward, clicks, post }: Pick<Opportunity, "reward" | "clicks" | "post">) {
  const pay = post ? post.agreed_click_reward ?? 0 : clicks?.pay ?? 0;
  const most = Math.max(0, Math.min((post ? post.click_limit : clicks?.limit) ?? 0, clicks?.left ?? (post?.click_limit ?? 0)));
  return { total: Math.round((post?.agreed_reward ?? reward) * 100 + pay * most * 100) / 100, most, upTo: pay > 0 && most > 0 };
}

export const APPROVED = ["approved", "reward_pending", "reward_credited", "completed"] as const;

const statuses: Record<string, [string, Tone]> = {
  initiated: ["Ready to post", "plain"], ready_to_publish: ["Ready to post", "plain"], awaiting_evidence: ["Send proof", "wait"],
  submitted: ["In review", "wait"], under_verification: ["In review", "wait"], approved: ["Approved", "good"],
  reward_pending: ["Approved", "good"], reward_credited: ["Earned", "good"], completed: ["Earned", "good"],
  rejected: ["Not approved", "bad"], cancelled: ["Cancelled", "plain"], expired: ["Ran out of time", "plain"],
};
export const placementStatus = (p: { placement_status: string; can_resubmit: boolean }): [string, Tone] =>
  p.can_resubmit ? ["Send a new screenshot", "bad"] : (statuses[p.placement_status] ?? [p.placement_status, "plain"]);

const list = (words: string[], last: "and" | "or") => words.length > 1 ? `${words.slice(0, -1).join(", ")} ${last} ${words.at(-1)}` : words[0];
const short = (words: string[]) => words.length > 4 ? [...words.slice(0, 3), `${words.length - 3} other places`] : words;

export const reasonText = (reasons: string[]) => `Your audience includes ${list(reasons, "and")}.`;
export const missingText = (missing: string[]) => `Not in your audience: ${missing.join(", ")}.`;

/** Why this person cannot accept, or null when they can. */
export const blockText = ({ block, needs }: Pick<Opportunity, "block" | "needs">) =>
  block === "own_business" ? "This is your own business's campaign, so you can't accept it."
    : block === "location" ? `You can't accept this one. It needs contacts in ${list(short(needs), "or")}.`
      : block ? "This campaign is not open to you." : null;
