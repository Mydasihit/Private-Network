import type { Metadata } from "next";
import { Form, TextField } from "@/components/form";
import { PageHeading } from "@/components/ui";
import { saveCampaignBudget } from "@/features/campaigns/actions";
import { requireDraft } from "@/features/campaigns/data";

export const metadata: Metadata = { title: "Reward and budget" };

export default async function Page({ params }: PageProps<"/advertiser/campaigns/[id]/budget">) {
  const { supabase, campaign } = await requireDraft(params);
  const { data } = await supabase.from("platform_settings").select("key, value").in("key", ["reward_default_image", "reward_default_video"]);
  const suggested = data?.find((s) => s.key === `reward_default_${campaign.asset?.asset_type ?? "image"}`)?.value;
  return (
    <>
      <PageHeading title="Reward and budget" back={{ href: `/advertiser/campaigns/${campaign.id}`, label: "campaign" }}>
        You pay a fixed amount for each approved post. We add a {Math.round(campaign.platform_fee_rate * 100)}% fee on top of the reward.
      </PageHeading>
      <Form action={saveCampaignBudget.bind(null, campaign.id)} submit="Save and see the total">
        <TextField name="reward" label="Reward for each person, in naira" initial={campaign.summary.reward ?? String(suggested ?? "")} inputMode="numeric" />
        <TextField name="placements" label="How many people should share it?" initial={campaign.summary.placements} inputMode="numeric" />
      </Form>
    </>
  );
}
