import type { Metadata } from "next";
import { PageHeading } from "@/components/ui";
import { requireDraft } from "@/features/campaigns/data";
import { DetailsForm } from "@/features/campaigns/details-form";

export const metadata: Metadata = { title: "Offer and dates" };

export default async function Page({ params }: PageProps<"/advertiser/campaigns/[id]/details">) {
  const { campaign } = await requireDraft(params);
  return (
    <>
      <PageHeading title="Offer and dates" back={{ href: `/advertiser/campaigns/${campaign.id}`, label: "campaign" }} />
      <DetailsForm campaign={campaign} />
    </>
  );
}
