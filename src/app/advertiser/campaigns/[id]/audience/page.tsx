import type { Metadata } from "next";
import { ChoiceField, Form } from "@/components/form";
import { PageHeading } from "@/components/ui";
import { saveCampaignAudience } from "@/features/campaigns/actions";
import { requireDraft } from "@/features/campaigns/data";
import { AGE_RANGES, COMMUNITIES, INTERESTS, STATES } from "@/lib/options";

export const metadata: Metadata = { title: "Who to reach" };

export default async function Page({ params }: PageProps<"/advertiser/campaigns/[id]/audience">) {
  const { campaign } = await requireDraft(params);
  return (
    <>
      <PageHeading title="Who to reach" back={{ href: `/advertiser/campaigns/${campaign.id}`, label: "campaign" }}>
        Choose at least one thing. We match on what people tell us about their contacts, so treat it as a guide.
      </PageHeading>
      <Form action={saveCampaignAudience.bind(null, campaign.id)} submit="Save">
        <ChoiceField name="age_ranges" label="Ages" optional initial={campaign.audience("age_range")} options={AGE_RANGES} />
        <ChoiceField name="interests" label="Interests" optional initial={campaign.audience("interest")} options={INTERESTS} />
        <ChoiceField name="communities" label="Kinds of contacts" optional initial={campaign.audience("community")} options={COMMUNITIES} />
        <ChoiceField name="locations" label="Where they live" hint="Only people with contacts in these states can take part. Leave empty for all of Nigeria." optional initial={campaign.audience("location")} options={STATES} />
      </Form>
    </>
  );
}
