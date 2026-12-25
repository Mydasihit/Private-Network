import type { Metadata } from "next";
import { ButtonLink, PageHeading } from "@/components/ui";
import { CampaignCard } from "@/features/placements/card";
import { requireOnboarded, withPreviews } from "@/features/placements/data";

export const metadata: Metadata = { title: "Saved" };

export default async function Page() {
  const { supabase } = await requireOnboarded();
  const { data, error } = await supabase.rpc("publisher_saved");
  if (error) throw new Error("Could not load saved campaigns", { cause: error });
  const items = await withPreviews(supabase, data);
  return (
    <>
      <PageHeading title="Saved">Saving does not hold a place for you.</PageHeading>
      {items.length === 0 && <div className="space-y-4"><p>You have not saved any campaigns.</p><ButtonLink href="/publisher/feed">See campaigns</ButtonLink></div>}
      <div className="mx-auto max-w-xl space-y-6">{items.map((item) => <CampaignCard key={item.id} item={item} />)}</div>
    </>
  );
}
