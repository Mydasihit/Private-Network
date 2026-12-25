import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Form } from "@/components/form";
import { Notice, PageHeading } from "@/components/ui";
import { finishSandboxPayment } from "@/features/funding/actions";
import { formatNaira } from "@/lib/format";
import { requireAdvertiser } from "@/lib/session";

export const metadata: Metadata = { title: "Test payment" };

/** Stands in for a payment provider's checkout page. */
export default async function Page({ params }: PageProps<"/advertiser/wallet/pay/[id]">) {
  const [{ supabase }, { id }] = await Promise.all([requireAdvertiser(), params]);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { data } = await supabase.from("funding_transactions")
    .select("amount, transaction_status").eq("id", id).eq("payment_provider", "sandbox").maybeSingle();
  if (!data) notFound();
  if (data.transaction_status !== "pending") redirect("/advertiser/wallet");
  return (
    <div className="space-y-6">
      <PageHeading title={`Pay ${formatNaira(data.amount)}`} back={{ href: "/advertiser/wallet", label: "wallet" }} />
      <Notice tone="wait" title="This is a test payment">A real payment page will replace this one. No bank or card is charged.</Notice>
      <div className="flex flex-col gap-3 sm:flex-row">
        <Form action={finishSandboxPayment.bind(null, id, true)} submit="Pretend it worked" />
        <Form action={finishSandboxPayment.bind(null, id, false)} submit="Pretend it failed" kind="secondary" />
      </div>
    </div>
  );
}
