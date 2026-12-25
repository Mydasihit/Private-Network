import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CopyValue } from "@/components/copy";
import { Form, TextArea, TextField } from "@/components/form";
import { Facts, Notice, PageHeading } from "@/components/ui";
import { decideWithdrawal, failPayout, recordPayout } from "@/features/finance/actions";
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
  const paying = w.withdrawal_status === "processing";
  const details = paying ? await supabase.rpc("payout_details", { p_withdrawal_id: id }).maybeSingle() : null;
  if (details?.error && details.error.code !== "P0001") throw new Error("Could not load the bank details", { cause: details.error });
  const owner = w.wallets?.publishers?.profiles;
  const count = (status: string) => (rewards.data ?? []).filter((r) => r.obligation_status === status).length;
  return (
    <div className="space-y-8">
      <div>
        <PageHeading title={formatNaira(w.amount)} back={{ href: "/admin/withdrawals", label: "withdrawals" }}>{owner?.full_name}</PageHeading>
        <WithdrawalBadge status={w.withdrawal_status} />
      </div>
      {owner?.account_status !== "active" && <Notice tone="bad">This person is suspended.</Notice>}
      {paying && (details?.data ? (
        <section className="space-y-4">
          <div><h2>Send the money</h2>
            <p className="mt-1 text-muted">Make this transfer from your bank app. Before you send, check that the bank shows the same name. Nothing is sent from here.</p></div>
          <Facts items={[
            ["Bank", <strong key="b" className="text-lg">{details.data.bank_name}</strong>],
            ["Account number", <CopyValue key="n" value={details.data.account_number} label="account number" />],
            ["Name on the account", <strong key="a" className="text-lg">{details.data.account_name}</strong>],
            ["Amount", <strong key="m" className="text-lg tabular-nums">{formatNaira(w.amount)}</strong>],
          ]} />
          <div className="grid gap-8 sm:grid-cols-2">
            <div><h3 className="mb-3 font-bold">I have sent it</h3>
              <Form action={recordPayout.bind(null, id)} submit="Record as paid">
                <TextField name="reference" label="Bank reference" hint="From the transfer receipt. They will see it." maxLength={100} />
                <TextField name="fee" label="Bank charge, in naira" optional inputMode="numeric" />
              </Form></div>
            <div><h3 className="mb-3 font-bold">I could not send it</h3>
              <Form action={failPayout.bind(null, id)} submit="Return to their earnings" kind="danger"><TextArea name="reason" label="Reason" hint="They will see this." maxLength={500} /></Form></div>
          </div>
        </section>
      ) : <Notice tone="bad">{details?.error?.message ?? "We do not have the full account number."}</Notice>)}
      <Facts items={[
        ["Bank", `${w.payout_accounts?.bank_name}, ending ${w.payout_accounts?.account_last4}`],
        ["Name on the account", w.payout_accounts?.account_name],
        ["Name on the profile", owner?.full_name],
        ["Bank account added", w.payout_accounts && formatTime(w.payout_accounts.created_at)],
        ["Asked", formatTime(w.requested_at)],
        ["Rewards earned", String(count("credited"))],
        ["Rewards taken back", String(count("reversed"))],
        ["Withdrawals paid before", String(before.count ?? 0)],
        ["Bank reference", w.payout_reference],
        ["Bank charge", w.provider_fee ? formatNaira(w.provider_fee) : "None"],
        ["Note", w.decision_reason],
      ]} />
      {w.withdrawal_status === "requested" && (
        <section className="grid gap-8 sm:grid-cols-2">
          <div><h2 className="mb-1">Pay</h2><p className="mb-3 text-muted">This shows the full account number and marks it as yours to pay, so nobody pays it twice.</p><Form action={decideWithdrawal.bind(null, id, true)} submit={`Start paying ${formatNaira(w.amount)}`} /></div>
          <div><h2 className="mb-3">Reject</h2>
            <Form action={decideWithdrawal.bind(null, id, false)} submit="Reject" kind="danger"><TextArea name="reason" label="Reason" hint="They will see this. The money goes back to their earnings." maxLength={500} /></Form></div>
        </section>
      )}
      {w.withdrawal_status === "paid" && (
        <details className="border-t border-line pt-4">
          <summary className="min-h-11 cursor-pointer py-2 font-semibold text-bad">The bank sent the money back</summary>
          <p className="mt-2 mb-4 text-muted">Only after you see it back in the bank. It returns the amount to their earnings.</p>
          <Form action={failPayout.bind(null, id)} submit="Record as sent back" kind="danger"><TextArea name="reason" label="Reason" hint="They will see this." maxLength={500} /></Form>
        </details>
      )}
    </div>
  );
}
