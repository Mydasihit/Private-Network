import { Badge, type Tone } from "@/components/ui";

const statuses: Record<string, [string, Tone]> = {
  requested: ["Requested", "wait"], under_review: ["Requested", "wait"], approved: ["Being paid", "wait"],
  processing: ["Being paid", "wait"], paid: ["Paid", "good"], rejected: ["Not approved", "bad"], cancelled: ["Cancelled", "plain"], failed: ["Did not go through", "bad"],
};

export function WithdrawalBadge({ status }: { status: string }) {
  const [label, tone] = statuses[status] ?? [status, "plain"];
  return <Badge label={label} tone={tone} />;
}
