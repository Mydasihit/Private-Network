import { randomUUID } from "node:crypto";
import type { Metadata } from "next";
import Link from "next/link";
import { Form, TextField } from "@/components/form";
import { ButtonLink, Notice, PageHeading } from "@/components/ui";
import { cancelWithdrawal, requestWithdrawal } from "@/features/finance/actions";
import { WithdrawalBadge } from "@/features/finance/view";
import { requireOnboarded } from "@/features/placements/data";
import type { Agreed } from "@/features/placements/types";
import { formatDate, formatNaira } from "@/lib/format";

export const metadata: Metadata = { title: "Earnings" };

export default async function Page({ searchParams }: PageProps<"/publisher/earnings">) {
  const [{ supabase, publisher }, { done }] = await Promise.all([requireOnboarded(), searchParams]);
  const [earnings, rewards, bank, withdrawals, settings] = await Promise.all([
    supabase.rpc("publisher_earnings").single(),
    supabase.from("reward_obligations").select("id, reward_amount, credited_at, placement_id, placements(creative_snapshot)")
      .eq("obligation_status", "credited").order("credited_at", { ascending: false }).limit(50),
    supabase.from("payout_accounts").select("bank_name, account_last4").eq("publisher_id", publisher.id).eq("is_active", true).maybeSingle(),
    supabase.from("withdrawal_requests").select("*, wallets!inner(publisher_id)").eq("wallets.publisher_id", publisher.id).order("requested_at", { ascending: false }).limit(20),
    supabase.from("platform_settings").select("key, value").in("key", ["withdrawal_minimum", "payment_mode"]),
  ]);
  const failed = earnings.error ?? rewards.error ?? bank.error ?? withdrawals.error ?? settings.error;
  if (failed) throw new Error("Could not load your earnings", { cause: failed });
  const setting = Object.fromEntries(settings.data!.map((s) => [s.key, s.value]));
  const minimum = Number(setting.withdrawal_minimum);
  const open = setting.payment_mode === "sandbox";
  const { available, waiting, lifetime } = earnings.data!;
  return (
    <div className="space-y-8">
      <PageHeading title="Earnings" />
      {done === "bank" && <Notice tone="good">Your bank account is saved.</Notice>}
      {done === "withdrawal" && <Notice tone="good" title="We have your request">Our team checks each withdrawal before it is paid.</Notice>}
      <section className="rounded-lg bg-indigo-deep p-5 text-white">
        <p className="text-white/85">In your wallet</p>
        <p className="font-display text-4xl font-bold tabular-nums">{formatNaira(available)}</p>
        <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-white/20 pt-4 tabular-nums">
          <div><dt className="text-sm text-white/85">Waiting for approval</dt><dd className="font-bold">{formatNaira(waiting)}</dd></div>
          <div><dt className="text-sm text-white/85">Earned so far</dt><dd className="font-bold">{formatNaira(lifetime)}</dd></div>
        </dl>
      </section>
      <section className="space-y-4">
        <h2>Withdraw</h2>
        {!open ? <Notice>Withdrawals are not open yet. Your balance is safe here until they are.</Notice> : (
          <>
            <Notice tone="wait" title="Test mode">This money is pretend. Nothing reaches a real bank.</Notice>
            {!bank.data ? (
              <><p>Add the bank account you want to be paid into. It must be in your own name.</p><ButtonLink href="/publisher/earnings/bank">Add bank account</ButtonLink></>
            ) : (
              <>
                <p>Paid to {bank.data.bank_name}, ending {bank.data.account_last4}. <Link href="/publisher/earnings/bank" className="font-semibold text-indigo underline">Change</Link></p>
                {available < minimum ? <p className="text-muted">You can withdraw once you have {formatNaira(minimum)}.</p> : (
                  <Form action={requestWithdrawal} submit="Withdraw">
                    <input type="hidden" name="key" value={randomUUID()} />
                    <TextField name="amount" label="Amount in naira" inputMode="numeric" initial={available} hint={`From ${formatNaira(minimum)} to ${formatNaira(available)}. No fee.`} />
                  </Form>
                )}
              </>
            )}
          </>
        )}
        {withdrawals.data!.length > 0 && (
          <ul className="divide-y divide-line border-t border-line">
            {withdrawals.data!.map((w) => (
              <li key={w.id} className="space-y-2 py-3">
                <div className="flex items-center justify-between gap-4">
                  <span><span className="block font-semibold tabular-nums">{formatNaira(w.amount)}</span><span className="text-sm text-muted">{formatDate(w.requested_at)}</span></span>
                  <WithdrawalBadge status={w.withdrawal_status} />
                </div>
                {w.decision_reason && <p className="text-muted">{w.decision_reason} The money is back in your wallet.</p>}
                {w.withdrawal_status === "requested" && <Form action={cancelWithdrawal.bind(null, w.id)} submit="Cancel withdrawal" kind="secondary" />}
              </li>
            ))}
          </ul>
        )}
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
