import { randomUUID } from "node:crypto";
import type { Metadata } from "next";
import Link from "next/link";
import { Form, TextField } from "@/components/form";
import { BalanceCard, Notice, PageHeading } from "@/components/ui";
import { startFunding } from "@/features/funding/actions";
import { TopUpBadge } from "@/features/funding/view";
import { formatDate, formatNaira } from "@/lib/format";
import { requireAdvertiser } from "@/lib/session";

export const metadata: Metadata = { title: "Balance" };

export default async function Page({ searchParams }: PageProps<"/advertiser/balance">) {
  const [{ supabase, advertiser }, { done }] = await Promise.all([requireAdvertiser(), searchParams]);
  const [balance, funding, mode] = await Promise.all([
    supabase.rpc("advertiser_balance", { p_advertiser_id: advertiser.id }).single(),
    supabase.from("funding_transactions")
      .select("id, amount, transaction_status, sent_at, decision_note, provider_reference, created_at, wallets!inner(advertiser_id)")
      .eq("wallets.advertiser_id", advertiser.id)
      .order("created_at", { ascending: false }).limit(50),
    supabase.from("platform_settings").select("value").eq("key", "payment_mode").single(),
  ]);
  const failed = balance.error ?? funding.error ?? mode.error;
  if (failed) throw new Error("Could not load the balance", { cause: failed });
  const { available, reserved } = balance.data!;

  return (
    <div className="space-y-8">
      <PageHeading title="Balance" back={{ href: "/advertiser", label: "business" }}>Campaigns are paid from here. Each one stops when its budget is used.</PageHeading>
      {done === "sent" && <Notice tone="good" title="Thank you. We are looking for your transfer">We will tell you here once it is in your balance.</Notice>}
      <BalanceCard large label="Ready to spend" amount={formatNaira(available)}>
        <dl className="flex basis-full justify-between border-t border-white/20 pt-3"><dt className="text-white/90">Set aside for campaigns</dt><dd className="font-bold tabular-nums">{formatNaira(reserved)}</dd></dl>
      </BalanceCard>
      <section>
        <h2 className="mb-3">Top up</h2>
        {mode.data!.value === "off" ? <p className="text-muted">Payments are not open yet.</p>
          : advertiser.verification_status !== "verified" ? <p className="text-muted">You can top up once your business is verified.</p>
          : (
            <div className="space-y-4">
              {mode.data!.value === "sandbox" && <Notice tone="wait" title="Test mode">This money is pretend. Do not send a real transfer.</Notice>}
              <Form action={startFunding} submit="Continue">
                <input type="hidden" name="key" value={randomUUID()} />
                <TextField name="amount" label="Amount in naira" inputMode="numeric" hint="You pay by bank transfer. Next, we show you where to send it." />
              </Form>
            </div>
          )}
      </section>
      <section>
        <h2 className="mb-3">Top-ups</h2>
        {funding.data!.length === 0 && <p className="text-muted">Money you add will be listed here.</p>}
        <ul className="panel divide-y divide-line">
          {funding.data!.map((row) => (
            <li key={row.id} className="py-3">
              <div className="flex items-center justify-between gap-4">
                <span>
                  <span className="block font-bold tabular-nums">{formatNaira(row.amount)}</span>
                  <span className="text-sm text-muted">{formatDate(row.created_at)}, {row.provider_reference}</span>
                </span>
                {row.transaction_status === "pending" && !row.sent_at
                  ? <Link href={`/advertiser/balance/${row.id}`} className="inline-flex min-h-11 items-center font-semibold text-plum underline">See bank details</Link>
                  : <TopUpBadge status={row.transaction_status} sent={Boolean(row.sent_at)} />}
              </div>
              {row.decision_note && <p className="mt-1 text-muted">{row.decision_note}</p>}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
