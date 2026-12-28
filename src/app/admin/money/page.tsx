import type { Metadata } from "next";
import { Form, TextArea, TextField } from "@/components/form";
import { ButtonLink, Notice, PageHeading } from "@/components/ui";
import { recordReconciliation } from "@/features/finance/actions";
import { formatDate, formatNaira, formatTime } from "@/lib/format";
import { staffPage } from "@/lib/session";

export const metadata: Metadata = { title: "Money" };

const HELD = { payment_clearing: "In the bank", provider_fees: "Spent on bank charges" };
const OWED = {
  advertiser_wallet: "Business balances", campaign_reserve: "Set aside for campaigns", publisher_wallet: "Owed to publishers",
  payout_reserve: "Withdrawals to pay", platform_revenue: "Platform revenue",
};

const CHECKS: Record<string, string> = {
  campaign_reserve: "Campaign budgets", payout_reserve: "Withdrawals to pay", publisher_wallet: "Rewards less withdrawals", advertiser_funding: "Top-ups confirmed", click_holds: "Clicks waiting to be paid",
};

export default async function Page({ searchParams }: PageProps<"/admin/money">) {
  const { refunded } = await searchParams;
  const [{ permissions }, [overview, recent, mode, checks, reconciled, backup]] = await staffPage("finance.read", (supabase) => Promise.all([
    supabase.rpc("finance_overview"),
    supabase.from("ledger_transactions").select("id, description, created_at, ledger_entries(entry_side, amount)")
      .order("created_at", { ascending: false }).limit(25),
    supabase.from("platform_settings").select("value").eq("key", "payment_mode").single(),
    supabase.rpc("finance_checks"),
    supabase.from("reconciliations").select("*").order("created_at", { ascending: false }).limit(5),
    supabase.rpc("backup_status"),
  ]));
  const failed = overview.error ?? recent.error ?? mode.error ?? checks.error ?? reconciled.error ?? backup.error;
  if (failed) throw new Error("Could not load the ledger", { cause: failed });

  const balances = Object.fromEntries(overview.data!.map((r) => [r.account_type, r.balance]));
  // Whole kobo, so adding does not drift.
  const total = (group: object) => Object.keys(group).reduce((sum, key) => sum + Math.round((balances[key] ?? 0) * 100), 0);
  const [held, owed] = [total(HELD), total(OWED)];
  const copy = backup.data![0];
  const table = (title: string, group: Record<string, string>, sum: number) => (
    <section>
      <h2 className="mb-2">{title}</h2>
      <dl className="panel divide-y divide-line tabular-nums">
        {Object.entries(group).map(([key, label]) => (
          <div key={key} className="flex justify-between gap-4 py-2.5"><dt>{label}</dt><dd>{formatNaira(balances[key] ?? 0)}</dd></div>
        ))}
        <div className="flex justify-between gap-4 py-2.5 font-bold"><dt>Total</dt><dd>{formatNaira(sum / 100)}</dd></div>
      </dl>
    </section>
  );
  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <PageHeading title="Money" />
        {permissions.includes("withdrawals.manage") && (
          <div className="flex flex-wrap gap-3">
            <ButtonLink href="/admin/topups" kind="secondary">Top-ups</ButtonLink>
            <ButtonLink href="/admin/withdrawals" kind="secondary">Withdrawals</ButtonLink>
            <ButtonLink href="/admin/money/refund" kind="secondary">Record a refund</ButtonLink>
          </div>
        )}
      </div>
      {typeof refunded === "string" && <Notice tone="good">The refund is recorded.</Notice>}
      {mode.data!.value === "sandbox" && <Notice tone="wait" title="Test mode">Every amount here is pretend.</Notice>}
      {held === owed
        ? <Notice tone="good" title="The ledger adds up">Money in equals money owed and earned. This does not compare it with a bank statement.</Notice>
        : <Notice tone="bad" title={`The ledger is out by ${formatNaira(Math.abs(held - owed) / 100)}`}>Stop payouts and find the cause first.</Notice>}
      {copy && (copy.late
        ? <Notice tone="bad" title="The daily backup is late">{copy.saved_at ? `The last one was saved ${formatTime(copy.saved_at)}.` : "None has been saved yet."}</Notice>
        : <p className="text-muted">Last backup: {formatTime(copy.saved_at)}</p>)}
      <div className="grid gap-8 sm:grid-cols-2">{table("Money in", HELD, held)}{table("Owed and earned", OWED, owed)}</div>
      <section>
        <h2 className="mb-2">Records against the ledger</h2>
        <ul className="panel divide-y divide-line tabular-nums">
          {checks.data!.map((c) => (
            <li key={c.name} className="flex justify-between gap-4 py-2.5">
              <span>{CHECKS[c.name] ?? c.name}</span>
              {c.expected === c.actual ? <span className="font-semibold text-good">Agrees, {formatNaira(c.actual)}</span>
                : <span className="font-semibold text-bad">Records say {formatNaira(c.expected)}, ledger says {formatNaira(c.actual)}</span>}
            </li>
          ))}
        </ul>
      </section>
      <section className="space-y-4">
        <h2>Bank balance</h2>
        {reconciled.data!.length === 0 && <p className="text-muted">Not compared yet.</p>}
        <ul className="panel divide-y divide-line">
          {reconciled.data!.map((r) => (
            <li key={r.id} className="py-2.5">
              <span className="flex justify-between gap-4"><span>{formatTime(r.created_at)}</span>
                <span className={`font-semibold tabular-nums ${r.difference ? "text-bad" : "text-good"}`}>{r.difference ? `Out by ${formatNaira(r.difference)}` : "Matches"}</span></span>
              {r.note && <span className="text-muted">{r.note}</span>}
            </li>
          ))}
        </ul>
        {permissions.includes("withdrawals.manage") && (
          <Form action={recordReconciliation} submit="Compare" kind="secondary">
            <TextField name="statement" label="Balance on the statement, in naira" inputMode="numeric" />
            <TextArea name="note" label="Why it differs, if it does" optional maxLength={500} />
          </Form>
        )}
      </section>
      <section>
        <h2 className="mb-2">Latest movements</h2>
        {recent.data!.length === 0 && <p className="text-muted">Nothing has moved yet.</p>}
        <ul className="panel divide-y divide-line">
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
