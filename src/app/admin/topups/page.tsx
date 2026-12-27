import type { Metadata } from "next";
import Link from "next/link";
import { ButtonLink, Notice, PageHeading } from "@/components/ui";
import { TopUpBadge } from "@/features/funding/view";
import { formatNaira, formatTime } from "@/lib/format";
import { staffPage } from "@/lib/session";

export const metadata: Metadata = { title: "Top-ups" };

export default async function Page({ searchParams }: PageProps<"/admin/topups">) {
  const params = await searchParams;
  const all = params.show !== "waiting";
  const [, { data, error }] = await staffPage("withdrawals.manage", (supabase) => {
    const query = supabase.from("funding_transactions").select("*, wallets(advertisers(business_name))");
    return all
      ? query.order("created_at", { ascending: false }).limit(100)
      : query.eq("transaction_status", "pending").not("sent_at", "is", null).order("sent_at").limit(100);
  });
  if (error) throw new Error("Could not load top-ups", { cause: error });
  const tab = (active: boolean) => `inline-flex min-h-11 items-center border-b-4 font-semibold ${active ? "border-orchid" : "border-transparent text-muted"}`;
  return (
    <>
      <PageHeading title="Top-ups" back={{ href: "/admin/money", label: "money" }}>When a transfer reaches the bank, add it to the business&apos;s balance here.</PageHeading>
      <div className="mb-6"><ButtonLink href="/admin/topups/new">Add a top-up</ButtonLink></div>
      {params.done === "confirmed" && <div className="mb-6"><Notice tone="good">Confirmed. The money is in their balance.</Notice></div>}
      {params.done === "closed" && <div className="mb-6"><Notice tone="good">Closed. They have been told.</Notice></div>}
      <nav aria-label="Filter" className="flex gap-6 border-b border-line">
        <Link href="/admin/topups" aria-current={all ? "page" : undefined} className={tab(all)}>Latest 100</Link>
        <Link href="/admin/topups?show=waiting" aria-current={all ? undefined : "page"} className={tab(!all)}>Older requests waiting</Link>
      </nav>
      {data.length === 0 && <p className="py-10 text-muted">{all ? "No top-ups yet." : "No requests are waiting."}</p>}
      <ul className="panel divide-y divide-line">
        {data.map((t) => (
          <li key={t.id}>
            <Link href={`/admin/topups/${t.id}`} className="flex min-h-16 items-center justify-between gap-4 py-3 hover:text-plum">
              <span><span className="block font-bold tabular-nums">{formatNaira(t.amount)}, {t.provider_reference}</span>
                <span className="text-muted">{t.wallets?.advertisers?.business_name}, {formatTime(t.sent_at ?? t.created_at)}</span></span>
              <TopUpBadge status={t.transaction_status} sent={Boolean(t.sent_at)} />
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
