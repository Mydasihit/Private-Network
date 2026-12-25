import { randomUUID } from "node:crypto";
import type { Metadata } from "next";
import Link from "next/link";
import { Form, TextField } from "@/components/form";
import { Notice, PageHeading, type Tone } from "@/components/ui";
import { startFunding } from "@/features/funding/actions";
import { formatDate, formatNaira } from "@/lib/format";
import { requireAdvertiser } from "@/lib/session";

export const metadata: Metadata = { title: "Wallet" };

const outcomes: Record<string, [string, Tone]> = {
  pending: ["Not finished", "wait"], succeeded: ["Added", "good"], failed: ["Failed", "bad"],
};
const colour: Record<Tone, string> = { good: "text-good", bad: "text-bad", wait: "text-wait", plain: "" };

export default async function Page() {
  const { supabase, advertiser } = await requireAdvertiser();
  const [balance, funding, mode] = await Promise.all([
    supabase.rpc("advertiser_balance", { p_advertiser_id: advertiser.id }).single(),
    supabase.from("funding_transactions")
      .select("id, amount, transaction_status, payment_provider, created_at, wallets!inner(advertiser_id)")
      .eq("wallets.advertiser_id", advertiser.id)
      .order("created_at", { ascending: false }).limit(50),
    supabase.from("platform_settings").select("value").eq("key", "payment_mode").single(),
  ]);
  const failed = balance.error ?? funding.error ?? mode.error;
  if (failed) throw new Error("Could not load the wallet", { cause: failed });
  const { available, reserved } = balance.data!;

  return (
    <div className="space-y-8">
      <PageHeading title="Wallet" back={{ href: "/advertiser", label: "business" }} />
      <dl className="grid gap-5 rounded-lg bg-indigo-deep p-5 text-white sm:grid-cols-2">
        <div>
          <dt className="text-white/85">Free to use</dt>
          <dd className="font-display text-3xl font-bold tabular-nums">{formatNaira(available)}</dd>
        </div>
        <div>
          <dt className="text-white/85">Set aside for campaigns</dt>
          <dd className="font-display text-3xl font-bold tabular-nums">{formatNaira(reserved)}</dd>
        </div>
      </dl>
      <section>
        <h2 className="mb-3">Add money</h2>
        {mode.data!.value !== "sandbox" ? <p className="text-muted">Payments are not open yet.</p>
          : advertiser.verification_status !== "verified" ? <p className="text-muted">You can add money once your business is verified.</p>
          : (
            <div className="space-y-4">
              <Notice tone="wait" title="Test mode">This money is pretend. No bank or card is charged.</Notice>
              <Form action={startFunding} submit="Continue">
                <input type="hidden" name="key" value={randomUUID()} />
                <TextField name="amount" label="Amount in naira" inputMode="numeric" />
              </Form>
            </div>
          )}
      </section>
      <section>
        <h2 className="mb-3">History</h2>
        {funding.data!.length === 0 && <p className="text-muted">Money you add will be listed here.</p>}
        <ul className="divide-y divide-line">
          {funding.data!.map((row) => {
            const [label, tone] = outcomes[row.transaction_status] ?? [row.transaction_status, "plain"];
            return (
              <li key={row.id} className="flex items-center justify-between gap-4 py-3">
                <span>
                  <span className="block font-bold tabular-nums">{formatNaira(row.amount)}</span>
                  <span className="text-sm text-muted">{formatDate(row.created_at)}{row.payment_provider === "sandbox" && ", test payment"}</span>
                </span>
                {row.transaction_status === "pending"
                  ? <Link href={`/advertiser/wallet/pay/${row.id}`} className="inline-flex min-h-11 items-center font-semibold text-indigo underline">Finish paying</Link>
                  : <span className={`font-semibold ${colour[tone]}`}>{label}</span>}
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
