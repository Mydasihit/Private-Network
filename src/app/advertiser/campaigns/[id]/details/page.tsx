import type { Metadata } from "next";
import { PageHeading } from "@/components/ui";
import { requireEditable } from "@/features/campaigns/data";
import { DetailsForm } from "@/features/campaigns/details-form";

export const metadata: Metadata = { title: "Offer and dates" };

export default async function Page({ params }: PageProps<"/advertiser/campaigns/[id]/details">) {
  const { campaign, form } = await requireEditable(params);
  return (
    <>
      <PageHeading title="Offer and dates" back={{ href: `/advertiser/campaigns/${campaign.id}`, label: "campaign" }}>
        {campaign.live && "The goal and dates change at once. We check a new name, product or description first, and the approved ones stay up until then."}
      </PageHeading>
      <DetailsForm campaign={form} />
    </>
  );
}
