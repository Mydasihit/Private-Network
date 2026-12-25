import type { Metadata } from "next";
import Link from "next/link";
import { Badge, ButtonLink, PageHeading } from "@/components/ui";
import { requireOnboarded, signedUrls } from "@/features/placements/data";
import { placementStatus, type Agreed } from "@/features/placements/types";
import { formatDate, formatNaira } from "@/lib/format";

export const metadata: Metadata = { title: "Your posts" };

const APPROVED = ["approved", "reward_pending", "reward_credited", "completed"] as const;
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
      <PageHeading title="Your posts" />
      <nav aria-label="Filter" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-3">
        {Object.entries(filters).map(([key, [label]]) => (
          <Link key={key} href={key === "all" ? "/publisher/posts" : `/publisher/posts?show=${key}`} aria-current={show === key ? "page" : undefined}
            className={`inline-flex min-h-11 shrink-0 items-center rounded-full border px-4 font-semibold ${show === key ? "border-indigo bg-indigo text-white" : "border-line"}`}>{label}</Link>
        ))}
      </nav>
      {rows.length === 0 && <div className="space-y-4 py-6"><p>{show === "all" ? "You have not accepted a campaign yet." : "Nothing here."}</p><ButtonLink href="/publisher/feed">See campaigns</ButtonLink></div>}
      <ul className="divide-y divide-line">
        {rows.map((p) => {
          const [label, tone] = placementStatus(p);
          const url = urls.get(p.agreed.storage_path);
          return (
            <li key={p.id}>
              <Link href={`/publisher/posts/${p.id}`} className="flex items-center gap-4 py-3 hover:bg-wash">
                {url
                  // eslint-disable-next-line @next/next/no-img-element -- a private link that expires
                  ? <img src={url} alt="" loading="lazy" className="size-16 shrink-0 rounded-lg bg-wash object-cover" />
                  : <span className="grid size-16 shrink-0 place-items-center rounded-lg bg-wash text-sm text-muted">Video</span>}
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-bold">{p.agreed.name}</span>
                  <span className="block truncate text-sm text-muted">{p.agreed.business_name}, {formatDate(p.published_at ?? p.initiated_at)}</span>
                  <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1"><Badge label={label} tone={tone} /><span className="font-semibold tabular-nums">{formatNaira(p.agreed_reward)}</span></span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}
