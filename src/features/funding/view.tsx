import { Badge, type Tone } from "@/components/ui";

export function TopUpBadge({ status, sent }: { status: string; sent: boolean }) {
  const states: Record<string, [string, Tone]> = {
    pending: sent ? ["Waiting to be confirmed", "wait"] : ["Not paid yet", "plain"],
    succeeded: ["Added", "good"], failed: ["Not received", "bad"], cancelled: ["Cancelled", "plain"],
  };
  const [label, tone] = states[status] ?? [status, "plain"];
  return <Badge label={label} tone={tone} />;
}
