import { Badge, type Tone } from "@/components/ui";

const statuses: Record<string, [string, Tone]> = {
  requested: ["Waiting for approval", "wait"], under_review: ["Waiting for approval", "wait"], approved: ["On its way", "wait"],
  processing: ["On its way", "wait"], paid: ["Paid", "good"], rejected: ["Not approved", "bad"], cancelled: ["Cancelled", "plain"], failed: ["Did not go through", "bad"],
};

export function WithdrawalBadge({ status }: { status: string }) {
  const [label, tone] = statuses[status] ?? [status, "plain"];
  return <Badge label={label} tone={tone} />;
}
