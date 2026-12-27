import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { CopyValue } from "@/components/copy";
import { Form } from "@/components/form";
import { Facts, Notice, PageHeading } from "@/components/ui";
import { cancelFunding, markSent } from "@/features/funding/actions";
import { formatNaira } from "@/lib/format";
import { requireAdvertiser } from "@/lib/session";

export const metadata: Metadata = { title: "Pay by bank transfer" };

export default async function Page({ params }: PageProps<"/advertiser/balance/[id]">) {
  const [{ supabase }, { id }] = await Promise.all([requireAdvertiser(), params]);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { data } = await supabase.from("funding_transactions")
    .select("amount, transaction_status, sent_at, provider_reference, payment_provider").eq("id", id).maybeSingle();
  if (!data) notFound();
  if (data.transaction_status !== "pending" || data.sent_at) redirect("/advertiser/balance");
  const { data: bank, error } = await supabase.rpc("top_up_bank", { p_funding_id: id }).maybeSingle();
  if (error || !bank) throw new Error("Could not load the bank details", { cause: error });
  return (
    <div className="space-y-6">
      <PageHeading title={`Send ${formatNaira(data.amount)}`} back={{ href: "/advertiser/balance", label: "balance" }}>
        Make this transfer from your bank app. We add it to your balance once we see it arrive.
      </PageHeading>
      {data.payment_provider === "sandbox" && <Notice tone="wait" title="Test mode">This money is pretend. Do not send a real transfer.</Notice>}
      <Facts items={[
        ["Bank", <span key="b" className="text-lg font-bold">{bank.bank_name}</span>],
        ["Account number", <CopyValue key="n" value={bank.account_number} label="account number" />],
        ["Account name", <span key="a" className="text-lg font-bold">{bank.account_name}</span>],
        ["Amount", <span key="m" className="text-lg font-bold tabular-nums">{formatNaira(data.amount)}</span>],
        ["Put this in the narration or remark", <CopyValue key="r" value={data.provider_reference} label="reference" />],
      ]} />
      <p className="text-muted">The reference tells us the money is yours. Without it, confirming takes longer.</p>
      <Form action={markSent.bind(null, id)} submit="I have sent the money" />
      <Form action={cancelFunding.bind(null, id)} submit="Cancel this top-up" kind="quiet" />
    </div>
  );
}
