import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Form, TextArea, TextField } from "@/components/form";
import { Facts, Notice, PageHeading } from "@/components/ui";
import { confirmFunding, rejectFunding } from "@/features/funding/actions";
import { TopUpBadge } from "@/features/funding/view";
import { formatNaira, formatTime } from "@/lib/format";
import { requireStaff } from "@/lib/session";

export const metadata: Metadata = { title: "Top-up" };

export default async function Page({ params }: PageProps<"/admin/topups/[id]">) {
  const [{ supabase }, { id }] = await Promise.all([requireStaff("withdrawals.manage"), params]);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { data: t, error } = await supabase.from("funding_transactions").select("*, wallets(advertisers(business_name))").eq("id", id).maybeSingle();
  if (error) throw new Error("Could not load the top-up", { cause: error });
  if (!t) notFound();
  const done = t.transaction_status === "succeeded";
  return (
    <div className="space-y-8">
      <div>
        <PageHeading title={formatNaira(t.amount)} back={{ href: "/admin/topups", label: "top-ups" }}>{t.wallets?.advertisers?.business_name}</PageHeading>
        <TopUpBadge status={t.transaction_status} sent={Boolean(t.sent_at)} />
      </div>
      {t.payment_provider === "sandbox" && <Notice tone="wait" title="Test mode">This money is pretend.</Notice>}
      <Facts items={[
        ["Look for this reference", <strong key="r" className="text-lg select-all">{t.provider_reference}</strong>],
        ["They asked to add", formatNaira(t.requested_amount)],
        ["Started", formatTime(t.created_at)],
        ["They say they paid", t.sent_at ? formatTime(t.sent_at) : "Not yet"],
        ...(done ? [["Arrived", formatNaira(t.amount)], ["Bank reference", t.bank_reference], ["Confirmed", formatTime(t.confirmed_at!)]] as [string, string][] : []),
        ...(t.decision_note ? [["Note", t.decision_note]] as [string, string][] : []),
      ]} />
      {!done && (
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
      {done && <p className="text-muted">Confirmed by mistake? Record a refund on the Money page for the same amount, and say so in the reference.</p>}
    </div>
  );
}
