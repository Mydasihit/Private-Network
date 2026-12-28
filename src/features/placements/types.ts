import type { Tone } from "@/components/ui";

export type Opportunity = {
  id: string; name: string; business: string; description: string | null; reward: number;
  /** What the person can choose from. The first one is the cover. */
  files: { id: string; url: string | null; video: boolean }[]; caption: string; callToAction: string | null; instructions: string | null; destination: string;
  ends: string; placesLeft: number; available: boolean; reasons: string[]; saved: boolean; declined: boolean; placementId: string | null;
  /** The person's own post, once they have accepted. */
  post: { placement_status: string; can_resubmit: boolean; agreed_reward: number } | null;
  city: string | null; verified: boolean; great: boolean; audience: string[];
  /** Null when the person has not described their audience. */
  match: number | null; block: "location" | "own_business" | "removed" | null; missing: string[]; needs: string[];
};

/** What was agreed when the person accepted. Later campaign edits do not change it. */
export type Agreed = {
  name: string; business_name: string; caption: string; call_to_action: string | null; instructions: string | null;
  asset_type: string; storage_path: string; destination_url: string;
};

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

/** When to take the proof. WhatsApp removes a Status after 24 hours; the minimum is a platform setting. */
export const screenshotWindow = (minimumHours: number) => `Take your screenshot between ${minimumHours} and 24 hours after posting.`;
