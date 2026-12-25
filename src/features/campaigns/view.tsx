import { Badge, Facts, type Tone } from "@/components/ui";
import { formatDate, formatNaira } from "@/lib/format";
import { OBJECTIVES } from "@/lib/options";
import type { Campaign } from "./data";

const statuses: Record<string, [string, Tone]> = {
  draft: ["Draft", "plain"], pending_review: ["In review", "wait"], approved: ["Approved", "good"], scheduled: ["Scheduled", "good"],
  active: ["Running", "good"], paused: ["Paused", "wait"], completed: ["Finished", "plain"], cancelled: ["Cancelled", "plain"],
  rejected: ["Needs changes", "bad"],
};
export const campaignStatus = (status: string) => statuses[status] ?? ([status, "plain"] as [string, Tone]);

export const campaignDates = (c: { start_date: string | null; end_date: string | null }) =>
  c.start_date && c.end_date ? `${formatDate(c.start_date)} to ${formatDate(c.end_date)}` : "";

/** What a publisher will be asked to share. */
export function CreativePreview({ campaign }: { campaign: Campaign }) {
  const { asset, previewUrl } = campaign;
  if (!asset) return null;
  return (
    <figure className="mx-auto max-w-xs overflow-hidden rounded-lg bg-ink text-white">
      {previewUrl ? (asset.asset_type === "video"
        ? <video src={previewUrl} controls preload="metadata" className="max-h-96 w-full" />
        // eslint-disable-next-line @next/next/no-img-element -- a private link that expires, so it cannot be optimised ahead of time
        : <img src={previewUrl} alt="Campaign content" loading="lazy" className="max-h-96 w-full object-contain" />)
        : <p className="p-6 text-center">The preview did not load. Reload the page.</p>}
      <figcaption className="p-4 whitespace-pre-line">{campaign.caption}</figcaption>
    </figure>
  );
}

export function CampaignFacts({ campaign }: { campaign: Campaign }) {
  const list = (type: string) => campaign.audience(type).join(", ");
  return (
    <Facts items={[
      ["Product or service", campaign.product_or_service],
      ["Description", campaign.description],
      ["Goal", OBJECTIVES[campaign.objective as keyof typeof OBJECTIVES]],
      ["Dates", campaignDates(campaign)],
      ["People living in", list("location") || "Anywhere in Nigeria"],
      ["Ages", list("age_range")], ["Interests", list("interest")], ["Known through", list("community")],
      ["Opens", campaign.destination_url && <a href={campaign.destination_url} target="_blank" rel="noopener noreferrer nofollow" className="text-indigo underline">{campaign.destination_url}</a>],
      ["Call to action", campaign.call_to_action],
      ["Instructions", campaign.instructions],
    ]} />
  );
}

export function CostTable({ summary }: { summary: Campaign["summary"] }) {
  if (summary.total == null) return null;
  const rows: [string, string][] = [
    ["Each person earns", formatNaira(summary.reward)],
    ["Our fee for each", formatNaira(summary.fee)],
    ["People sharing", summary.placements.toLocaleString("en-NG")],
  ];
  return (
    <dl className="divide-y divide-line border-y border-line tabular-nums">
      {rows.map(([label, value]) => <div key={label} className="flex justify-between gap-4 py-2.5"><dt>{label}</dt><dd>{value}</dd></div>)}
      <div className="flex justify-between gap-4 py-2.5 font-bold"><dt>Total</dt><dd>{formatNaira(summary.total)}</dd></div>
    </dl>
  );
}

export function CampaignBadge({ status }: { status: string }) {
  const [label, tone] = campaignStatus(status);
  return <Badge label={label} tone={tone} />;
}
