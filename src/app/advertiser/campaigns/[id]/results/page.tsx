import type { Metadata } from "next";
import { Form, TextArea } from "@/components/form";
import { Badge, buttonStyles, Numbers, PageHeading } from "@/components/ui";
import { requireCampaign } from "@/features/campaigns/data";
import { openDispute } from "@/features/finance/actions";
import { placementStatus } from "@/features/placements/types";
import { formatDate, formatNaira } from "@/lib/format";

export const metadata: Metadata = { title: "Results" };
const day = (value: unknown) => (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) ? value : undefined);

export default async function Page({ params, searchParams }: PageProps<"/advertiser/campaigns/[id]/results">) {
  const [{ supabase, campaign }, query] = await Promise.all([requireCampaign(params), searchParams]);
  const [from, to] = [day(query.from), day(query.to)];
  const [results, posts] = await Promise.all([
    supabase.rpc("campaign_results", { p_campaign_id: campaign.id, p_from: from, p_to: to }).single(),
    supabase.rpc("campaign_posts", { p_campaign_id: campaign.id }),
  ]);
  const failed = results.error ?? posts.error;
  if (failed) throw new Error("Could not load the results", { cause: failed });
  const r = results.data!;
  const paysClicks = campaign.summary.click_pay !== null || r.paid_clicks > 0;
  const n = (value: number) => value.toLocaleString("en-NG");
  const path = `/advertiser/campaigns/${campaign.id}/results`;
  const field = "mt-1 block min-h-12 rounded-2xl border border-muted/60 px-3";
  return (
    <div className="space-y-8">
      <PageHeading title="Results" back={{ href: `/advertiser/campaigns/${campaign.id}`, label: "campaign" }}>{campaign.name}</PageHeading>
      <form className="flex flex-wrap items-end gap-3">
        <label className="font-semibold">From<input type="date" name="from" defaultValue={from} className={field} /></label>
        <label className="font-semibold">To<input type="date" name="to" defaultValue={to} className={field} /></label>
        <button className={buttonStyles.secondary}>Show</button>
      </form>
      <section className="space-y-3">
        <h2>Checked by our team</h2>
        <Numbers items={[["Approved posts", n(r.approved)], ["In review", n(r.in_review)], ["Not approved", n(r.rejected)], ["People who accepted", n(r.accepted)], ["Say they posted", n(r.posted)]]} />
      </section>
      <section className="space-y-3">
        <h2>Clicks on their links</h2>
        <Numbers items={[["Clicks", n(r.clicks)], ["Different visitors, about", n(r.people)], ["Total spent per click", r.clicks ? formatNaira(Math.round((r.spent / r.clicks) * 100) / 100) : "None yet"],
          ...(paysClicks ? [["Clicks you paid for", n(r.paid_clicks)], ["Paid for clicks", formatNaira(r.click_cost)]] as [string, string][] : [])]} />
        {paysClicks && <p className="text-sm text-muted">You pay for the first click from each visitor to a post, and we pay it out a few days later, once we have checked it. Repeat visits and clicks we do not trust are free.</p>}
        <p className="text-sm text-muted">Clicks are not how many people saw a post. WhatsApp does not share views with anyone, so we cannot measure that. We do not track sales on your page yet.</p>
      </section>
      <section className="space-y-3">
        <h2>Money</h2>
        <Numbers items={[["Spent", formatNaira(r.spent)], [paysClicks ? "Held for posts and clicks" : "Held for accepted posts", formatNaira(r.held)], ["Still free", formatNaira(r.remaining)]]} />
        {(from || to) && <p className="text-sm text-muted">Held and free are as of now. The dates above do not change them.</p>}
      </section>
      <section>
        <h2 className="mb-1">Each post</h2>
        <p className="mb-2 text-muted">We show a code and a city, not names, to protect the people sharing.</p>
        {posts.data!.length === 0 && <p className="py-4">Nobody has accepted yet.</p>}
        <ul className="panel divide-y divide-line">
          {posts.data!.map((p) => {
            const [label, tone] = placementStatus(p);
            return (
              <li key={p.placement_id} className="py-3">
                <div className="flex items-center justify-between gap-4">
                  <span><span className="block font-bold">{p.code}{p.city && `, ${p.city}`}</span>
                    <span className="text-sm text-muted">{n(p.clicks)} {p.clicks === 1 ? "click" : "clicks"}{p.paid_clicks > 0 && `, ${n(p.paid_clicks)} paid`}{p.published_at && `, posted ${formatDate(p.published_at)}`}</span></span>
                  <Badge label={tone === "good" ? "Approved" : p.placement_status === "awaiting_evidence" ? "Posted" : label} tone={tone} />
                </div>
                {p.reported ? <p className="mt-2 text-sm text-muted">You reported this post.</p> : p.placement_status === "completed" && (
                  <details className="mt-1">
                    <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-semibold text-plum">Report a problem</summary>
                    <Form action={openDispute.bind(null, p.placement_id, "advertiser", path)} submit="Send report" kind="secondary">
                      <TextArea name="description" label="What is wrong with it?" hint="If we agree, the money goes back to your campaign." maxLength={1000} />
                    </Form>
                  </details>
                )}
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
