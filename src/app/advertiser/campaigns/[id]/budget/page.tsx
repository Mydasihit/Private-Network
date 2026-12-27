import type { Metadata } from "next";
import Link from "next/link";
import { Form, TextField } from "@/components/form";
import { ButtonLink, Facts, Notice, PageHeading } from "@/components/ui";
import { changeRunningBudget, checkRunningBudget, saveCampaignBudget } from "@/features/campaigns/actions";
import { requireEditable } from "@/features/campaigns/data";
import { formatNaira } from "@/lib/format";

export const metadata: Metadata = { title: "Reward and budget" };

export default async function Page({ params, searchParams }: PageProps<"/advertiser/campaigns/[id]/budget">) {
  const [{ supabase, advertiser, campaign }, query] = await Promise.all([requireEditable(params), searchParams]);
  const { reward, placements } = campaign.summary;
  const [newReward, newPeople] = [Number(query.reward), Number(query.people)];

  if (campaign.live && newReward > 0 && newPeople > 0) {
    const [preview, balance] = await Promise.all([
      supabase.rpc("preview_running_budget", { p_campaign_id: campaign.id, p_reward: newReward, p_placements: newPeople }).maybeSingle(),
      supabase.rpc("advertiser_balance", { p_advertiser_id: advertiser.id }).single(),
    ]);
    if (balance.error) throw new Error("Could not load the balance", { cause: balance.error });
    const back = `/advertiser/campaigns/${campaign.id}/budget`;
    if (!preview.data) return <Notice tone="bad" title="Check the numbers"><Link href={back} className="font-semibold underline">Go back and enter them again</Link></Notice>;
    const { change, taken, fee } = preview.data;
    const short = Math.max(0, Math.round((change - balance.data.available) * 100) / 100);
    const same = newReward === reward && newPeople === placements;
    return (
      <div className="space-y-6">
        <PageHeading title="Check this change" back={{ href: back, label: "reward and budget" }} />
        <Facts items={[
          ["Each person earns", newReward === reward ? formatNaira(reward) : `${formatNaira(reward)} now, ${formatNaira(newReward)} after`],
          ["Our fee for each", formatNaira(fee)],
          ["People sharing", newPeople === placements ? placements.toLocaleString("en-NG") : `${placements.toLocaleString("en-NG")} now, ${newPeople.toLocaleString("en-NG")} after`],
          ["Already accepted", taken ? `${taken.toLocaleString("en-NG")}. They keep the reward they agreed to.` : "Nobody yet"],
          [change < 0 ? "Goes back to your balance" : "Comes out of your balance", <strong key="c" className="text-lg tabular-nums">{formatNaira(Math.abs(change))}</strong>],
          ["Ready to spend after this", short > 0 ? null : formatNaira((Math.round(balance.data.available * 100) - Math.round(change * 100)) / 100)],
        ].filter(([, value]) => value !== null) as [string, string][]} />
        {newPeople === taken && !same && <Notice tone="wait">Nobody new can accept after this. The campaign finishes once the posts already accepted are checked.</Notice>}
        {same ? <Notice>Nothing changes.</Notice> : short > 0
          ? <Notice tone="wait" title={`Your balance is ${formatNaira(short)} short`}><Link href="/advertiser/balance" className="font-semibold underline">Top up</Link>, then come back to this.</Notice>
          : <Form action={changeRunningBudget.bind(null, campaign.id, newReward, newPeople, change)} submit="Make this change" />}
        <ButtonLink href={back} kind="secondary">Change something</ButtonLink>
      </div>
    );
  }

  const { data } = await supabase.from("platform_settings").select("key, value").in("key", ["reward_default_image", "reward_default_video"]);
  const suggested = data?.find((s) => s.key === `reward_default_${campaign.files[0]?.video ? "video" : "image"}`)?.value;
  return (
    <>
      <PageHeading title="Reward and budget" back={{ href: `/advertiser/campaigns/${campaign.id}`, label: "campaign" }}>
        You pay a fixed amount for each approved post. We add a {Math.round(campaign.platform_fee_rate * 100)}% fee on top of the reward.
        {campaign.live && " A new reward is for people who accept from now on."}
      </PageHeading>
      <Form action={(campaign.live ? checkRunningBudget : saveCampaignBudget).bind(null, campaign.id)} submit={campaign.live ? "See what changes" : "Save and see the total"}>
        <TextField name="reward" label="Reward for each person, in naira" initial={reward ?? String(suggested ?? "")} inputMode="numeric" />
        <TextField name="placements" label="How many people should share it?" hint={campaign.live ? "Count everyone, with the people who already accepted." : undefined} initial={placements} inputMode="numeric" />
      </Form>
    </>
  );
}
