import type { Metadata } from "next";
import Link from "next/link";
import { Badge, Notice, PageHeading } from "@/components/ui";
import { placementStatus, type Agreed } from "@/features/placements/types";
import { formatTime } from "@/lib/format";
import { staffPage } from "@/lib/session";

export const metadata: Metadata = { title: "Proof" };
const done: Record<string, string> = { approved: "Approved and paid.", rejected: "Rejected.", revision_requested: "Asked for another screenshot.",
  clicks_paid: "Clicks paid.", clicks_refused: "Clicks refused." };

export default async function Page({ searchParams }: PageProps<"/admin/placements">) {
  const params = await searchParams;
  const all = params.show === "all";
  const [, { data, error }] = await staffPage("placements.review", (supabase) => {
    const query = supabase.from("placements").select("*, publishers(profiles(full_name))");
    return all
      ? query.order("updated_at", { ascending: false }).limit(100)
      : query.or("placement_status.eq.submitted,click_state.eq.review").order("updated_at").limit(100);
  });
  if (error) throw new Error("Could not load posts", { cause: error });
  const tab = (active: boolean) => `inline-flex min-h-11 items-center border-b-4 font-semibold ${active ? "border-orchid" : "border-transparent text-muted"}`;
  return (
    <>
      <PageHeading title="Proof" back={{ href: "/admin", label: "dashboard" }} />
      {typeof params.done === "string" && done[params.done] && <div className="mb-6"><Notice tone="good">{done[params.done]} They have been told.</Notice></div>}
      <nav aria-label="Filter" className="flex gap-6 border-b border-line">
        <Link href="/admin/placements" aria-current={all ? undefined : "page"} className={tab(!all)}>Waiting</Link>
        <Link href="/admin/placements?show=all" aria-current={all ? "page" : undefined} className={tab(all)}>Latest 100</Link>
      </nav>
      {data.length === 0 && <p className="py-10 text-muted">{all ? "No posts yet." : "Nothing is waiting."}</p>}
      <ul className="panel divide-y divide-line">
        {data.map((p) => {
          const agreed = p.creative_snapshot as unknown as Agreed;
          const [label, tone] = p.click_state === "review" && p.placement_status !== "submitted" ? ["Check clicks", "wait"] as const : placementStatus(p);
          return (
            <li key={p.id}>
              <Link href={`/admin/placements/${p.id}`} className="flex min-h-16 items-center justify-between gap-4 py-3 hover:text-plum">
                <span><span className="block font-bold">{p.publishers?.profiles?.full_name ?? "No name"}</span><span className="text-muted">{agreed.name}, {formatTime(p.updated_at)}</span></span>
                <Badge label={label} tone={tone} />
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}
