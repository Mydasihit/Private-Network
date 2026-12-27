import type { Metadata } from "next";
import Link from "next/link";
import { Notice, PageHeading } from "@/components/ui";
import { WithdrawalBadge } from "@/features/finance/view";
import { formatNaira, formatTime } from "@/lib/format";
import { staffPage } from "@/lib/session";

export const metadata: Metadata = { title: "Withdrawals" };

export default async function Page({ searchParams }: PageProps<"/admin/withdrawals">) {
  const params = await searchParams;
  const all = params.show === "all";
  const [, { data, error }] = await staffPage("withdrawals.manage", (supabase) => {
    const query = supabase.from("withdrawal_requests").select("*, payout_accounts(account_name, bank_name, account_last4)");
    return all
      ? query.order("requested_at", { ascending: false }).limit(100)
      : query.in("withdrawal_status", ["requested", "processing"]).order("requested_at").limit(100);
  });
  if (error) throw new Error("Could not load withdrawals", { cause: error });
  const tab = (active: boolean) => `inline-flex min-h-11 items-center border-b-4 font-semibold ${active ? "border-orchid" : "border-transparent text-muted"}`;
  return (
    <>
      <PageHeading title="Withdrawals" back={{ href: "/admin/money", label: "money" }}>You send each one from the bank, then record it here.</PageHeading>
      {params.done === "paid" && <div className="mb-6"><Notice tone="good">Recorded as paid. They can see it now.</Notice></div>}
      {params.done === "returned" && <div className="mb-6"><Notice tone="good">The money is back in their earnings, and they have been told.</Notice></div>}
      <nav aria-label="Filter" className="flex gap-6 border-b border-line">
        <Link href="/admin/withdrawals" aria-current={all ? undefined : "page"} className={tab(!all)}>Waiting</Link>
        <Link href="/admin/withdrawals?show=all" aria-current={all ? "page" : undefined} className={tab(all)}>Latest 100</Link>
      </nav>
      {data.length === 0 && <p className="py-10 text-muted">{all ? "No withdrawals yet." : "No withdrawals are waiting."}</p>}
      <ul className="panel divide-y divide-line">
        {data.map((w) => (
          <li key={w.id}>
            <Link href={`/admin/withdrawals/${w.id}`} className="flex min-h-16 items-center justify-between gap-4 py-3 hover:text-plum">
              <span><span className="block font-bold tabular-nums">{formatNaira(w.amount)}</span><span className="text-muted">{w.payout_accounts?.account_name}, {formatTime(w.requested_at)}</span></span>
              <WithdrawalBadge status={w.withdrawal_status} />
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
