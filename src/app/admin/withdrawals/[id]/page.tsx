import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Form, TextArea } from "@/components/form";
import { Facts, Notice, PageHeading } from "@/components/ui";
import { decideWithdrawal, finishSandboxPayout } from "@/features/finance/actions";
import { WithdrawalBadge } from "@/features/finance/view";
import { formatNaira, formatTime } from "@/lib/format";
import { requireStaff } from "@/lib/session";

export const metadata: Metadata = { title: "Withdrawal" };

export default async function Page({ params }: PageProps<"/admin/withdrawals/[id]">) {
  const [{ supabase }, { id }] = await Promise.all([requireStaff("withdrawals.manage"), params]);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { data: w, error } = await supabase.from("withdrawal_requests")
    .select("*, payout_accounts(*), wallets(publishers(profiles(full_name, account_status)))").eq("id", id).maybeSingle();
  if (error) throw new Error("Could not load the withdrawal", { cause: error });
  if (!w) notFound();
  const [rewards, before] = await Promise.all([
    supabase.from("reward_obligations").select("obligation_status").eq("publisher_wallet_id", w.publisher_wallet_id),
    supabase.from("withdrawal_requests").select("id", { count: "exact", head: true }).eq("publisher_wallet_id", w.publisher_wallet_id).eq("withdrawal_status", "paid"),
  ]);
  const owner = w.wallets?.publishers?.profiles;
  const count = (status: string) => (rewards.data ?? []).filter((r) => r.obligation_status === status).length;
  return (
    <div className="space-y-8">
      <div>
        <PageHeading title={formatNaira(w.amount)} back={{ href: "/admin/withdrawals", label: "withdrawals" }}>{owner?.full_name}</PageHeading>
        <WithdrawalBadge status={w.withdrawal_status} />
      </div>
      {owner?.account_status !== "active" && <Notice tone="bad">This person is suspended.</Notice>}
      <Facts items={[
        ["Bank", `${w.payout_accounts?.bank_name}, ending ${w.payout_accounts?.account_last4}`],
        ["Name on the account", w.payout_accounts?.account_name],
        ["Name on the profile", owner?.full_name],
        ["Bank account added", w.payout_accounts && formatTime(w.payout_accounts.created_at)],
        ["Asked", formatTime(w.requested_at)],
        ["Rewards paid", String(count("credited"))],
        ["Rewards taken back", String(count("reversed"))],
        ["Withdrawals paid before", String(before.count ?? 0)],
        ["Reference", w.payout_reference],
        ["Note", w.decision_reason],
      ]} />
      {w.withdrawal_status === "requested" && (
        <section className="grid gap-8 sm:grid-cols-2">
          <div><h2 className="mb-3">Approve</h2><Form action={decideWithdrawal.bind(null, id, true)} submit={`Approve ${formatNaira(w.amount)}`} /></div>
          <div><h2 className="mb-3">Reject</h2>
            <Form action={decideWithdrawal.bind(null, id, false)} submit="Reject" kind="danger"><TextArea name="reason" label="Reason" hint="They will see this. The money goes back to their wallet." maxLength={500} /></Form></div>
        </section>
      )}
      {w.withdrawal_status === "processing" && w.payout_provider === "sandbox" && (
        <section className="space-y-4">
          <Notice tone="wait" title="Test payout">No bank is contacted. Choose what a payment provider would report.</Notice>
          <div className="flex flex-wrap gap-3">
            <Form action={finishSandboxPayout.bind(null, id, true)} submit="Report paid" />
            <Form action={finishSandboxPayout.bind(null, id, false)} submit="Report failed" kind="danger" />
          </div>
        </section>
      )}
    </div>
  );
}
