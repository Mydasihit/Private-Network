import type { Tone } from "@/components/ui";

export type Opportunity = {
  id: string; name: string; business: string; description: string | null; reward: number; video: boolean;
  previewUrl: string | null; caption: string; callToAction: string | null; instructions: string | null; destination: string;
  ends: string; placesLeft: number; available: boolean; reasons: string[]; saved: boolean; declined: boolean; placementId: string | null;
  city: string | null; verified: boolean; great: boolean; audience: string[];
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
  reward_pending: ["Approved", "good"], reward_credited: ["Paid to wallet", "good"], completed: ["Paid to wallet", "good"],
  rejected: ["Not approved", "bad"], cancelled: ["Cancelled", "plain"], expired: ["Ran out of time", "plain"],
};
export const placementStatus = (p: { placement_status: string; can_resubmit: boolean }): [string, Tone] =>
  p.can_resubmit ? ["Send a new screenshot", "bad"] : (statuses[p.placement_status] ?? [p.placement_status, "plain"]);

export const reasonText = (reasons: string[]) => {
  if (!reasons.length) return "Open to everyone";
  const list = reasons.length > 1 ? `${reasons.slice(0, -1).join(", ")} and ${reasons.at(-1)}` : reasons[0];
  return `Your audience includes ${list}`;
};
