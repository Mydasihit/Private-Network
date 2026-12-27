import type { Metadata } from "next";
import { ButtonLink, Chips, PageHeading } from "@/components/ui";
import { requireOnboarded, signedUrls } from "@/features/placements/data";
import { PlacementRow } from "@/features/placements/row";
import { APPROVED, type Agreed } from "@/features/placements/types";

export const metadata: Metadata = { title: "My posts" };

const filters = {
  all: ["All", null],
  active: ["Active", ["initiated", "ready_to_publish", "awaiting_evidence"]],
  pending: ["Pending", ["submitted", "under_verification"]],
  approved: ["Approved", APPROVED],
  rejected: ["Rejected", ["rejected"]],
  completed: ["Completed", ["completed", "cancelled", "expired"]],
} as const;

export default async function Page({ searchParams }: PageProps<"/publisher/posts">) {
  const [{ supabase, publisher }, params] = await Promise.all([requireOnboarded(), searchParams]);
  const show = typeof params.show === "string" && params.show in filters ? (params.show as keyof typeof filters) : "all";
  const wanted = filters[show][1];
  let query = supabase.from("placements").select("*").eq("publisher_id", publisher.id);
  if (wanted) query = query.in("placement_status", [...wanted]);
  const { data, error } = await query.order("initiated_at", { ascending: false }).limit(100);
  if (error) throw new Error("Could not load your posts", { cause: error });
  const rows = data.map((p) => ({ ...p, agreed: p.creative_snapshot as unknown as Agreed }));
  const urls = await signedUrls(supabase, "creatives", rows.filter((r) => r.agreed.asset_type === "image").map((r) => r.agreed.storage_path));

  return (
    <>
      <PageHeading title="My posts" />
      <div className="mb-3">
        <Chips label="Filter" items={Object.entries(filters).map(([key, [label]]) => (
          { href: key === "all" ? "/publisher/posts" : `/publisher/posts?show=${key}`, label, active: show === key }))} />
      </div>
      {rows.length === 0 && <div className="space-y-4 py-6"><p>{show === "all" ? "You have not accepted a campaign yet." : "Nothing here."}</p><ButtonLink href="/publisher/feed">See campaigns</ButtonLink></div>}
      <ul className="panel divide-y divide-line px-2.5">
        {rows.map((p) => <PlacementRow key={p.id} placement={p} agreed={p.agreed} url={urls.get(p.agreed.storage_path)} />)}
      </ul>
    </>
  );
}
