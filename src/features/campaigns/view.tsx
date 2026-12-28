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

/** What a publisher will be asked to share. `known` holds the files already approved, so a reviewer can see which are new. */
export function CreativePreview({ campaign: { files, caption, content_format }, known }: { campaign: Campaign; known?: string[] }) {
  if (!files.length) return null;
  return (
    <figure className={`mx-auto overflow-hidden rounded-2xl bg-ink text-white ${files.length > 1 ? "max-w-xl" : "max-w-xs"}`}>
      <div className={files.length > 1 ? "grid grid-cols-2 gap-1 sm:grid-cols-3" : ""}>
        {files.map(({ id, url, video }, i) => (
          <div key={id} className="relative grid place-items-center">
            {!url ? <p className="p-6 text-center">The preview did not load. Reload the page.</p>
              : video ? <video src={url} controls preload="metadata" aria-label={`Video ${i + 1}`} className="max-h-96 w-full" />
              // eslint-disable-next-line @next/next/no-img-element -- a private link that expires, so it cannot be optimised ahead of time
              : <img src={url} alt={files.length > 1 ? `Image ${i + 1}` : "Campaign content"} loading="lazy" className="max-h-96 w-full object-contain" />}
            {known && !known.includes(id) && <span className="absolute top-2 left-2 rounded-full bg-white px-2.5 py-0.5 text-sm font-semibold text-plum">New</span>}
          </div>
        ))}
      </div>
      <figcaption className="p-4 whitespace-pre-line">{caption}{files.length > 1 && <span className="mt-2 block text-sm text-white/80">{content_format === "carousel" ? "A carousel. Each person posts all of these, in this order." : "Each person chooses one of these to post."}</span>}</figcaption>
    </figure>
  );
}

const FORMATS: Record<string, string> = { carousel: "Everyone posts all of them, as a carousel", choose_one: "Each person picks one" };
const FIELDS: Record<keyof Changes, string> = {
  name: "Campaign name", product_or_service: "Product or service", description: "Description", creative_asset_ids: "Images and videos", content_format: "How they are posted", caption: "Words to share",
  call_to_action: "Call to action", destination_url: "Web page to open", instructions: "Instructions",
};

/** Each field that waits for review, as it is now and as it would be. */
export function ChangeList({ campaign, changes }: { campaign: Campaign; changes: Changes }) {
  const now: Omit<Changes, "creative_asset_ids"> = campaign;
  const show = (field: string, value: string | null | undefined) => (field === "content_format" ? FORMATS[value!] : value) || "Empty";
  return (
    <ul className="panel divide-y divide-line">
      {(Object.keys(FIELDS) as (keyof Changes)[]).filter((f) => f in changes).map((field) => (
        <li key={field} className="py-3">
          <p className="font-bold">{FIELDS[field]}</p>
          {field === "creative_asset_ids" ? <p>{campaign.files.length} now, {changes[field]!.length} after this change</p> : (
            <dl className="mt-1 grid grid-cols-[3rem_1fr] gap-x-2 gap-y-1 break-words whitespace-pre-line">
              <dt className="text-sm leading-6 text-muted">Now</dt><dd className="min-w-0 text-muted">{show(field, now[field])}</dd>
              <dt className="text-sm leading-6 text-muted">New</dt><dd className="min-w-0">{show(field, changes[field])}</dd>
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

/** `total` is what is really set aside in all, which differs from the sum once the pay has changed. */
export function CostTable({ summary: s, total = s.total }: { summary: Campaign["summary"]; total?: number }) {
  if (s.total == null) return null;
  const row = (title: string, count: number, one: string, many: string, pay: number, fee: number, sum: number) => (
    <div className="flex justify-between gap-4 py-3">
      <dt><span className="block font-semibold">{title}</span>
        <span className="block text-sm text-muted">{count.toLocaleString("en-NG")} {count === 1 ? one : many}, each {formatNaira(pay)} to the person and {formatNaira(fee)} our fee</span></dt>
      <dd className="shrink-0">{formatNaira(sum)}</dd>
    </div>
  );
  return (
    <dl className="panel divide-y divide-line tabular-nums">
      {row("Reach", s.placements, "post", "posts", s.reward, s.fee, s.posts_total)}
      {s.clicks > 0 && row("Clicks", s.clicks, "click", "clicks", s.click_pay, s.click_fee, s.clicks_total)}
      <div className="flex justify-between gap-4 py-3 font-bold"><dt>Total</dt><dd>{formatNaira(total)}</dd></div>
      {total !== s.total && <p className="py-2.5 text-sm text-muted">People who accepted before a change keep the pay they agreed to, so the total is not a simple sum.</p>}
    </dl>
  );
}

export function CampaignBadge({ status }: { status: string }) {
  const [label, tone] = campaignStatus(status);
  return <Badge label={label} tone={tone} />;
}
