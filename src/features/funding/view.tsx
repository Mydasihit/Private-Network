import { Badge, type Tone } from "@/components/ui";
import { formatNaira } from "@/lib/format";

export function TopUpBadge({ status, sent }: { status: string; sent: boolean }) {
  const states: Record<string, [string, Tone]> = {
    pending: sent ? ["Waiting to be confirmed", "wait"] : ["Not paid yet", "plain"],
    succeeded: ["Added", "good"], failed: ["Not received", "bad"], cancelled: ["Cancelled", "plain"],
    reversed: ["Taken back", "bad"],
  };
  const [label, tone] = states[status] ?? [status, "plain"];
  return <Badge label={label} tone={tone} />;
}

/** Opens WhatsApp with a message ready to send. The person can still change it. */
export function topUpChat(number: string, business: string, need?: { amount: number; campaign: string }) {
  const message = need
    ? `Hello, please top up ${business} on Private Network with ${formatNaira(need.amount)} for my campaign "${need.campaign}".`
    : `Hello, please top up my business, ${business}, on Private Network.`;
  return `https://wa.me/${number.replace(/\D/g, "")}?text=${encodeURIComponent(message)}`;
}
