import { Badge, Facts, type Tone } from "@/components/ui";
import { formatDate, formatNaira } from "@/lib/format";
import { OBJECTIVES } from "@/lib/options";
import type { Campaign, Changes } from "./data";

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
    <figure className="mx-auto max-w-xs overflow-hidden rounded-2xl bg-ink text-white">
      {previewUrl ? (asset.asset_type === "video"
        ? <video src={previewUrl} controls preload="metadata" className="max-h-96 w-full" />
        // eslint-disable-next-line @next/next/no-img-element -- a private link that expires, so it cannot be optimised ahead of time
        : <img src={previewUrl} alt="Campaign content" loading="lazy" className="max-h-96 w-full object-contain" />)
        : <p className="p-6 text-center">The preview did not load. Reload the page.</p>}
      <figcaption className="p-4 whitespace-pre-line">{campaign.caption}</figcaption>
    </figure>
  );
}

const FIELDS: Record<keyof Changes, string> = {
  name: "Campaign name", product_or_service: "Product or service", description: "Description", creative_asset_id: "Image or video", caption: "Words to share",
  call_to_action: "Call to action", destination_url: "Web page to open", instructions: "Instructions",
};

/** Each field that waits for review, as it is now and as it would be. */
export function ChangeList({ campaign, changes }: { campaign: Campaign; changes: Changes }) {
  const now: Changes = campaign;
  return (
    <ul className="panel divide-y divide-line">
      {(Object.keys(FIELDS) as (keyof Changes)[]).filter((f) => f in changes).map((field) => (
        <li key={field} className="py-3">
          <p className="font-bold">{FIELDS[field]}</p>
          {field === "creative_asset_id" ? <p>A new file</p> : (
            <dl className="mt-1 grid grid-cols-[3rem_1fr] gap-x-2 gap-y-1 break-words whitespace-pre-line">
              <dt className="text-sm leading-6 text-muted">Now</dt><dd className="min-w-0 text-muted">{now[field] || "Empty"}</dd>
              <dt className="text-sm leading-6 text-muted">New</dt><dd className="min-w-0">{changes[field] || "Empty"}</dd>
            </dl>
          )}
        </li>
      ))}
    </ul>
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
      ["Opens", campaign.destination_url && <a href={campaign.destination_url} target="_blank" rel="noopener noreferrer nofollow" className="text-plum underline">{campaign.destination_url}</a>],
      ["Call to action", campaign.call_to_action],
      ["Instructions", campaign.instructions],
    ]} />
  );
}

/** `total` is what is really set aside in all, which differs from the sum once the reward has changed. */
export function CostTable({ summary, total = summary.total }: { summary: Campaign["summary"]; total?: number }) {
  if (summary.total == null) return null;
  const rows: [string, string][] = [
    ["Each person earns", formatNaira(summary.reward)],
    ["Our fee for each", formatNaira(summary.fee)],
    ["People sharing", summary.placements.toLocaleString("en-NG")],
  ];
  return (
    <dl className="panel divide-y divide-line tabular-nums">
      {rows.map(([label, value]) => <div key={label} className="flex justify-between gap-4 py-2.5"><dt>{label}</dt><dd>{value}</dd></div>)}
      <div className="flex justify-between gap-4 py-2.5 font-bold"><dt>Total</dt><dd>{formatNaira(total)}</dd></div>
      {total !== summary.total && <p className="py-2.5 text-sm text-muted">People who accepted before a change keep the reward they agreed to, so the total is not a simple sum.</p>}
    </dl>
  );
}

export function CampaignBadge({ status }: { status: string }) {
  const [label, tone] = campaignStatus(status);
  return <Badge label={label} tone={tone} />;
}
