import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { Form } from "@/components/form";
import { ButtonLink, Facts, Notice, PageHeading } from "@/components/ui";
import { changeRunningBudget, checkRunningBudget, saveCampaignBudget } from "@/features/campaigns/actions";
import { budgetLines, CONTENT_TYPES, contentType } from "@/features/campaigns/budget";
import { BudgetFields } from "@/features/campaigns/budget-fields";
import { requireEditable } from "@/features/campaigns/data";
import { formatNaira } from "@/lib/format";

export const metadata: Metadata = { title: "Pay and budget" };
const number = (value: number) => value.toLocaleString("en-NG");

export default async function Page({ params, searchParams }: PageProps<"/advertiser/campaigns/[id]/budget">) {
  const [{ supabase, advertiser, campaign }, query] = await Promise.all([requireEditable(params), searchParams]);
  const { summary } = campaign;
  const [reward, people] = [Number(query.reward), Number(query.people)];

  if (campaign.live && reward > 0 && people > 0) {
    const [click, clicks] = Number(query.click) > 0 && Number(query.clicks) > 0 ? [Number(query.click), Number(query.clicks)] : [];
    const [preview, balance] = await Promise.all([
      supabase.rpc("preview_running_budget", { p_campaign_id: campaign.id, p_reward: reward, p_placements: people, p_click_pay: click, p_clicks: clicks }).maybeSingle(),
      supabase.rpc("advertiser_balance", { p_advertiser_id: advertiser.id }).single(),
    ]);
    if (balance.error) throw new Error("Could not load the balance", { cause: balance.error });
    const back = `/advertiser/campaigns/${campaign.id}/budget`;
    if (!preview.data) return <Notice tone="bad" title="Check the numbers"><Link href={back} className="font-semibold underline">Go back and enter them again</Link></Notice>;
    const { change, taken, fee, click_fee, click_budget, budget, clicks_counted } = preview.data;
    const short = Math.max(0, Math.round((change - balance.data.available) * 100) / 100);
    const same = reward === summary.reward && people === summary.placements && (click ?? null) === summary.click_pay && (clicks ?? null) === summary.clicks;
    const after = (now: number | null, then: number | undefined, show: (n: number) => string) =>
      (now ?? 0) === (then ?? 0) ? show(then ?? 0) : `${now ? show(now) : "Nothing"} now, ${then ? show(then) : "nothing"} after`;
    const withClicks = Boolean(click || summary.click_pay);
    return (
      <div className="space-y-6">
        <PageHeading title="Check this change" back={{ href: back, label: "pay and budget" }} />
        <Facts items={([
          ["Each person earns for a post", after(summary.reward, reward, formatNaira)],
          ["Our fee for each post", formatNaira(fee)],
          ["Posts it pays for", after(summary.placements, people, number)],
          ["Already accepted", taken ? `${number(taken)}. They keep the pay they agreed to.` : "Nobody yet"],
          ["Budget for posts after this", formatNaira((Math.round(budget * 100) - Math.round(click_budget * 100)) / 100)],
          ...(withClicks ? [
            ["The person earns for each click", after(summary.click_pay, click, formatNaira)],
            ["Our fee for each click", click ? formatNaira(click_fee) : null],
            ["Clicks it pays for", after(summary.clicks, clicks, number)],
            ["Already counted", clicks_counted ? `${number(clicks_counted)} ${clicks_counted === 1 ? "click" : "clicks"}` : null],
            ["Budget for clicks after this", formatNaira(click_budget)],
          ] : []),
          [change < 0 ? "Goes back to your balance" : "Comes out of your balance", <strong key="c" className="text-lg tabular-nums">{formatNaira(Math.abs(change))}</strong>],
          ["Ready to spend after this", short > 0 ? null : formatNaira((Math.round(balance.data.available * 100) - Math.round(change * 100)) / 100)],
        ] as [string, ReactNode][]).filter(([, value]) => value !== null)} />
        {people === taken && !same && <Notice tone="wait">Nobody new can accept after this. The campaign finishes once the posts already accepted are checked.</Notice>}
        {click && !summary.click_pay && taken > 0 && <Notice>Clicks are for people who accept from now on. People who already accepted earn for their post only.</Notice>}
        {same ? <Notice>Nothing changes.</Notice> : short > 0
          ? <Notice tone="wait" title={`Your balance is ${formatNaira(short)} short`}><Link href="/advertiser/balance" className="font-semibold underline">Top up</Link>, then come back to this.</Notice>
          : <Form action={changeRunningBudget.bind(null, campaign.id, { reward, people, click, clicks, change })} submit="Make this change" />}
        <ButtonLink href={back} kind="secondary">Change something</ButtonLink>
      </div>
    );
  }

  const type = contentType(campaign);
  const [settings, running] = await Promise.all([
    supabase.from("platform_settings").select("key, value").in("key", [`reward_default_${type}`, `click_default_${type}`, "recommended_people", "recommended_clicks_per_post"]),
    campaign.live ? supabase.rpc("running_budget", { p_campaign_id: campaign.id }).maybeSingle() : null,
  ]);
  const failed = settings.error ?? running?.error;
  if (failed) throw new Error("Could not load the budget", { cause: failed });
  const setting = (key: string) => Number(settings.data!.find((s) => s.key === key)?.value);
  const now = budgetLines(summary, running?.data ?? null);
  const chosen = summary.reward !== null; // the business has been here before
  return (
    <>
      <PageHeading title="Pay and budget" back={{ href: `/advertiser/campaigns/${campaign.id}`, label: "campaign" }}>
        Choose what you pay for, and a budget for each. {campaign.files.length
          ? `The amounts we suggest are for ${CONTENT_TYPES[type]}.`
          : "Add what people share first, and our suggestions will fit it."}
        {campaign.live && " New pay is for people who accept from now on."}
      </PageHeading>
      <Form action={(campaign.live ? checkRunningBudget : saveCampaignBudget).bind(null, campaign.id)} submit={campaign.live ? "See what changes" : "Save"}>
        <BudgetFields feeRate={campaign.platform_fee_rate} people={setting("recommended_people")} clicksPerPost={setting("recommended_clicks_per_post")}
          reach={{ pay: summary.reward ?? setting(`reward_default_${type}`), budget: now.posts?.budget ?? summary.posts_total, now: now.posts }}
          clicks={summary.clicks_offered || summary.click_pay ? {
            on: chosen ? summary.click_pay !== null : true,
            pay: summary.click_pay ?? setting(`click_default_${type}`),
            budget: summary.click_pay === null ? null : now.clicks?.budget ?? summary.clicks_total, now: now.clicks,
          } : undefined} />
      </Form>
    </>
  );
}
