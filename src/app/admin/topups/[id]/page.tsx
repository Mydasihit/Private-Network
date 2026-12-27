import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { Form, TextArea, TextField } from "@/components/form";
import { Facts, Notice, PageHeading } from "@/components/ui";
import { confirmFunding, rejectFunding, undoTopUp } from "@/features/funding/actions";
import { TopUpBadge } from "@/features/funding/view";
import { formatNaira, formatTime } from "@/lib/format";
import { staffPage } from "@/lib/session";

export const metadata: Metadata = { title: "Top-up" };

export default async function Page({ params, searchParams }: PageProps<"/admin/topups/[id]">) {
  const [{ id }, { done: just }] = await Promise.all([params, searchParams]);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [{ advertiser: own }, { data: t, error }] = await staffPage("withdrawals.manage", (supabase) =>
    supabase.from("funding_transactions").select("*, wallets(advertiser_id, advertisers(business_name)), profiles!funding_transactions_decided_by_fkey(full_name)").eq("id", id).maybeSingle());
  if (error) throw new Error("Could not load the top-up", { cause: error });
  if (!t) notFound();
  const done = t.transaction_status === "succeeded";
  const undone = t.transaction_status === "reversed";
  const byStaff = t.source === "staff";
  const ours = Boolean(own) && own?.id === t.wallets?.advertiser_id;
  return (
    <div className="space-y-8">
      {just === "added" && done && <Notice tone="good" title="Added">{formatNaira(t.amount)} is in the balance of {t.wallets?.advertisers?.business_name}. They have been told.</Notice>}
      {just === "undone" && undone && <Notice tone="good" title="Undone">The money is out of their balance and they have been told. You can add the correct amount with the same bank reference.</Notice>}
      <div>
        <PageHeading title={formatNaira(t.amount)} back={{ href: "/admin/topups", label: "top-ups" }}>{t.wallets?.advertisers?.business_name}</PageHeading>
        <TopUpBadge status={t.transaction_status} sent={Boolean(t.sent_at)} />
      </div>
      {t.payment_provider === "sandbox" && <Notice tone="wait" title="Test mode">This money is pretend.</Notice>}
      <Facts items={[
        ...(byStaff ? [["Our reference", t.provider_reference]] as [string, string][] : [
          ["Look for this reference", <strong key="r" className="text-lg select-all">{t.provider_reference}</strong>],
          ["They asked to add", formatNaira(t.requested_amount)],
          ["Started", formatTime(t.created_at)],
          ["They say they paid", t.sent_at ? formatTime(t.sent_at) : "Not yet"],
        ] as [string, ReactNode][]),
        ...(done || undone ? [["Arrived", formatNaira(t.amount)], ["Bank reference", t.bank_reference], ["Added", formatTime(t.confirmed_at!)]] as [string, string][] : []),
        ...(done && t.profiles ? [["Added by", t.profiles.full_name]] as [string, string][] : []),
        ...(t.decision_note ? [["Note", t.decision_note]] as [string, string][] : []),
      ]} />
      {ours && !undone && <Notice tone="wait" title="This is your own business">Another administrator has to make changes to its top-ups.</Notice>}
      {!done && !undone && !ours && (
        <section className="grid gap-8 sm:grid-cols-2">
          <div>
            <h2 className="mb-1">The money arrived</h2>
            <p className="mb-3 text-muted">Check the bank first. This adds the amount to their balance.</p>
            <Form action={confirmFunding.bind(null, id)} submit="Confirm and add to balance">
              <TextField name="received" label="Amount that arrived, in naira" inputMode="numeric" />
              <TextField name="reference" label="Bank reference" hint="From the statement or the credit alert." maxLength={100} />
              <TextField name="note" label="Why the amount differs, if it does" hint="They can see this." optional maxLength={500} />
            </Form>
          </div>
          {t.transaction_status === "pending" && (
            <div><h2 className="mb-1">It did not arrive</h2>
              <p className="mb-3 text-muted">You can still confirm it later if it turns up.</p>
              <Form action={rejectFunding.bind(null, id)} submit="Close this top-up" kind="danger"><TextArea name="reason" label="Reason" hint="They will see this." maxLength={500} /></Form></div>
          )}
        </section>
      )}
      {done && !ours && (
        <section>
          <h2 className="mb-1">Added by mistake?</h2>
          <p className="mb-3 text-muted">
            This takes {formatNaira(t.amount)} back out of their balance. Then add the correct amount. It only works while they have not used the money.
            If you are sending money back to them, <Link href="/admin/money/refund" className="font-semibold text-plum underline">record a refund</Link> instead.
          </p>
          <Form action={undoTopUp.bind(null, id)} submit="Undo this top-up" kind="danger"><TextArea name="reason" label="Reason" hint="They will see this." maxLength={500} /></Form>
        </section>
      )}
    </div>
  );
}
