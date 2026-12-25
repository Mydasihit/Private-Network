import type { Metadata } from "next";
import { Notice, PageHeading } from "@/components/ui";
import { formatDate, formatNaira } from "@/lib/format";
import { requireStaff } from "@/lib/session";

export const metadata: Metadata = { title: "Money" };

const HELD = { payment_clearing: "With the payment provider", provider_fees: "Paid in provider fees" };
const OWED = {
  advertiser_wallet: "Advertiser wallets", campaign_reserve: "Set aside for campaigns", publisher_wallet: "Publisher wallets",
  payout_reserve: "Withdrawals on the way", platform_revenue: "Platform revenue",
};

export default async function Page() {
  const { supabase } = await requireStaff("finance.read");
  const [overview, recent, mode] = await Promise.all([
    supabase.rpc("finance_overview"),
    supabase.from("ledger_transactions").select("id, description, created_at, ledger_entries(entry_side, amount)")
      .order("created_at", { ascending: false }).limit(25),
    supabase.from("platform_settings").select("value").eq("key", "payment_mode").single(),
  ]);
  const failed = overview.error ?? recent.error ?? mode.error;
  if (failed) throw new Error("Could not load the ledger", { cause: failed });

  const balances = Object.fromEntries(overview.data!.map((r) => [r.account_type, r.balance]));
  // Whole kobo, so adding does not drift.
  const total = (group: object) => Object.keys(group).reduce((sum, key) => sum + Math.round((balances[key] ?? 0) * 100), 0);
  const [held, owed] = [total(HELD), total(OWED)];
  const table = (title: string, group: Record<string, string>, sum: number) => (
    <section>
      <h2 className="mb-2">{title}</h2>
      <dl className="divide-y divide-line border-y border-line tabular-nums">
        {Object.entries(group).map(([key, label]) => (
          <div key={key} className="flex justify-between gap-4 py-2.5"><dt>{label}</dt><dd>{formatNaira(balances[key] ?? 0)}</dd></div>
        ))}
        <div className="flex justify-between gap-4 py-2.5 font-bold"><dt>Total</dt><dd>{formatNaira(sum / 100)}</dd></div>
      </dl>
    </section>
  );
  return (
    <div className="space-y-8">
      <PageHeading title="Money" />
      {mode.data!.value === "sandbox" && <Notice tone="wait" title="Test mode">Every amount here is pretend.</Notice>}
      {held === owed
        ? <Notice tone="good" title="The ledger adds up">Money in equals money owed and earned. This does not compare it with a bank statement.</Notice>
        : <Notice tone="bad" title={`The ledger is out by ${formatNaira(Math.abs(held - owed) / 100)}`}>Stop payouts and find the cause first.</Notice>}
      <div className="grid gap-8 sm:grid-cols-2">{table("Money in", HELD, held)}{table("Owed and earned", OWED, owed)}</div>
      <section>
        <h2 className="mb-2">Latest movements</h2>
        {recent.data!.length === 0 && <p className="text-muted">Nothing has moved yet.</p>}
        <ul className="divide-y divide-line">
          {recent.data!.map((row) => (
            <li key={row.id} className="flex justify-between gap-4 py-3">
              <span>{row.description}<span className="block text-sm text-muted">{formatDate(row.created_at)}</span></span>
              <span className="font-bold tabular-nums">
                {formatNaira(row.ledger_entries.filter((e) => e.entry_side === "debit").reduce((sum, e) => sum + Math.round(e.amount * 100), 0) / 100)}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
