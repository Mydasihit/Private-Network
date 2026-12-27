import type { Metadata } from "next";
import { PageHeading } from "@/components/ui";
import { DetailsForm } from "@/features/campaigns/details-form";
import { requireAdvertiser } from "@/lib/session";

export const metadata: Metadata = { title: "New campaign" };

export default async function Page() {
  await requireAdvertiser();
  return (
    <>
      <PageHeading title="New campaign" back={{ href: "/advertiser", label: "business" }}>You can save now and finish later. Nothing is charged yet.</PageHeading>
      <DetailsForm />
    </>
  );
}
