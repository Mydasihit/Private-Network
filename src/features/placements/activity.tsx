import Link from "next/link";
import { Icon, type IconName } from "@/components/icons";
import { BalanceCard } from "@/components/ui";
import { formatNaira } from "@/lib/format";
import type { requirePublisher } from "@/lib/session";
import { signedUrls } from "./data";
import { PlacementRow } from "./row";
import { APPROVED, type Agreed } from "./types";
import { WeekChart } from "./week-chart";

const DAY = 86_400_000;
const LAGOS = 3_600_000; // Nigeria is an hour ahead of UTC all year

/** How someone is doing: what they earned, their posts and this week. */
export async function Activity({ supabase, publisherId }: { supabase: Awaited<ReturnType<typeof requirePublisher>>["supabase"]; publisherId: string }) {
  const now = new Date().getTime() + LAGOS; // this page is always rendered for the request
  const today = (Math.floor(now / DAY) + 3) % 7; // 0 is Monday
  const monday = (Math.floor(now / DAY) - today) * DAY - LAGOS;
  const count = () => supabase.from("placements").select("id", { count: "exact", head: true }).eq("publisher_id", publisherId);
  const [earnings, published, approved, pending, rewards, recent] = await Promise.all([
    supabase.rpc("publisher_earnings").single(),
    count().not("published_at", "is", null),
    count().in("placement_status", [...APPROVED]),
    count().in("placement_status", ["submitted", "under_verification"]),
    supabase.from("reward_obligations").select("reward_amount, credited_at").eq("obligation_status", "credited").gte("credited_at", new Date(monday - 7 * DAY).toISOString()),
    supabase.from("placements").select("*").eq("publisher_id", publisherId).order("initiated_at", { ascending: false }).limit(4),
  ]);
  const failed = earnings.error ?? published.error ?? approved.error ?? pending.error ?? rewards.error ?? recent.error;
  if (failed) throw new Error("Could not load your activity", { cause: failed });

  const days = Array<number>(14).fill(0); // last week, then this week
  for (const r of rewards.data!) days[Math.floor((new Date(r.credited_at!).getTime() - monday) / DAY) + 7] += r.reward_amount;
  const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
  const week = days.slice(7, 8 + today);
  const total = sum(week);
  // Compared with the same days last week, or a Monday would always look like a bad week.
  const before = sum(days.slice(0, today + 1));
  const change = before ? Math.round(((total - before) / before) * 100) : null;
  const rows = recent.data!.map((p) => ({ ...p, agreed: p.creative_snapshot as unknown as Agreed }));
  const urls = await signedUrls(supabase, "creatives", rows.filter((r) => r.agreed.asset_type === "image").map((r) => r.agreed.storage_path));
  const stats: [IconName, string, number, string][] = [
    ["send", "bg-transparent text-plum", published.count ?? 0, "Published"], ["check", "bg-[#1f9d4d] text-white", approved.count ?? 0, "Approved"],
    ["clock", "bg-[#d97706] text-white", pending.count ?? 0, "Pending"],
  ];
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <header><h1>Your activity</h1><p className="mt-0.5">Track your performance and earnings</p></header>
      <BalanceCard large label="Total earnings" amount={formatNaira(earnings.data!.lifetime)}>
        <Link href="/publisher/earnings" className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-white/45 px-4 text-sm font-medium hover:bg-white/10">Withdraw<Icon name="arrow-right" className="size-4" /></Link>
        <p className="basis-full border-t border-white/20 pt-2.5 text-sm text-white/90">{formatNaira(earnings.data!.available)} in your wallet now</p>
      </BalanceCard>
      <dl className="grid grid-cols-3 gap-2.5">
        {stats.map(([icon, disc, value, label]) => (
          <div key={label} className="flex flex-col items-center rounded-2xl border border-line bg-white py-3 shadow-card">
            <span className={`mb-1 grid size-7 place-items-center rounded-full ${disc}`}><Icon name={icon} className={icon === "send" ? "size-6" : "size-4.5"} filled={icon === "send"} /></span>
            <dt className="order-2 text-sm">{label}</dt><dd className="order-1 text-2xl leading-tight font-bold tabular-nums">{value.toLocaleString("en-NG")}</dd>
          </div>
        ))}
      </dl>
      <section className="rounded-2xl border border-line bg-white p-4 shadow-card">
        <div className="flex items-start justify-between gap-4">
          <h2>Earnings this week</h2>
          <p className="text-right"><strong className="block text-xl leading-tight tabular-nums">{formatNaira(total)}</strong>
            {change !== null && <span className={`text-sm font-medium ${change < 0 ? "text-bad" : "text-good"}`}>{change < 0 ? "↓" : "↑"} {Math.abs(change)}% on last week</span>}</p>
        </div>
        <WeekChart days={week} />
      </section>
      <section>
        <div className="mb-1 flex items-center justify-between"><h2>Recent placements</h2>
          <Link href="/publisher/posts" className="inline-flex min-h-11 items-center gap-1.5 font-medium text-plum">View all<Icon name="arrow-right" className="size-5" /></Link></div>
        {rows.length === 0 && <p className="text-muted">Campaigns you accept show up here.</p>}
        <ul className="panel divide-y divide-line px-2.5">{rows.map((p) => <PlacementRow key={p.id} placement={p} agreed={p.agreed} url={urls.get(p.agreed.storage_path)} />)}</ul>
      </section>
    </div>
  );
}
