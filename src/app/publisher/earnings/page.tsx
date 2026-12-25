import type { Metadata } from "next";
import Link from "next/link";
import { ButtonLink, PageHeading } from "@/components/ui";
import { requireOnboarded } from "@/features/placements/data";
import type { Agreed } from "@/features/placements/types";
import { formatDate, formatNaira } from "@/lib/format";

export const metadata: Metadata = { title: "Earnings" };

export default async function Page() {
  const { supabase } = await requireOnboarded();
  const [earnings, rewards] = await Promise.all([
    supabase.rpc("publisher_earnings").single(),
    supabase.from("reward_obligations").select("id, reward_amount, credited_at, placement_id, placements(creative_snapshot)")
      .eq("obligation_status", "credited").order("credited_at", { ascending: false }).limit(50),
  ]);
  if (earnings.error ?? rewards.error) throw new Error("Could not load your earnings", { cause: earnings.error ?? rewards.error });
  const { available, waiting, lifetime } = earnings.data!;
  return (
    <div className="space-y-8">
      <PageHeading title="Earnings" />
      <section className="rounded-lg bg-indigo-deep p-5 text-white">
        <p className="text-white/85">In your wallet</p>
        <p className="font-display text-4xl font-bold tabular-nums">{formatNaira(available)}</p>
        <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-white/20 pt-4 tabular-nums">
          <div><dt className="text-sm text-white/85">Waiting for approval</dt><dd className="font-bold">{formatNaira(waiting)}</dd></div>
          <div><dt className="text-sm text-white/85">Earned so far</dt><dd className="font-bold">{formatNaira(lifetime)}</dd></div>
        </dl>
      </section>
      <section>
        <h2 className="mb-2">Rewards</h2>
        {rewards.data!.length === 0 && <div className="space-y-4"><p>Rewards show up here once a post is approved.</p><ButtonLink href="/publisher/feed">See campaigns</ButtonLink></div>}
        <ul className="divide-y divide-line">
          {rewards.data!.map((r) => (
            <li key={r.id}>
              <Link href={`/publisher/posts/${r.placement_id}`} className="flex min-h-14 items-center justify-between gap-4 py-2.5 hover:bg-wash">
                <span><span className="block font-semibold">{(r.placements?.creative_snapshot as unknown as Agreed)?.name}</span><span className="text-sm text-muted">{formatDate(r.credited_at!)}</span></span>
                <span className="shrink-0 font-bold text-good tabular-nums">+{formatNaira(r.reward_amount)}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
