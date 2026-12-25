import type { Metadata } from "next";
import { ButtonLink, Notice, PageHeading } from "@/components/ui";
import { loadFeed, PAGE, requireOnboarded } from "@/features/placements/data";
import { Feed } from "@/features/placements/feed";

export const metadata: Metadata = { title: "Campaigns" };

export default async function Page() {
  const { supabase, publisher } = await requireOnboarded();
  const items = await loadFeed(supabase, 0);
  return (
    <div className="space-y-6">
      <PageHeading title="Campaigns for you" />
      {publisher.verification_status !== "verified" && (
        <Notice tone="wait" title="Look around while we review you">You can accept a campaign once you are verified.</Notice>
      )}
      {items.length ? <Feed key={items[0].id} first={items} page={PAGE} /> : (
        <div className="space-y-4 py-6">
          <p>Nothing matches your contacts right now. New campaigns show up here as they start.</p>
          <ButtonLink href="/publisher/audience" kind="secondary">Update your audience</ButtonLink>
        </div>
      )}
    </div>
  );
}
