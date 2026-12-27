import { randomUUID } from "node:crypto";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Form } from "@/components/form";
import { ButtonLink, Facts, Notice, PageHeading } from "@/components/ui";
import { addTopUp } from "@/features/funding/actions";
import { formatNaira, parseNaira } from "@/lib/format";
import { staffPage } from "@/lib/session";

export const metadata: Metadata = { title: "Check the top-up" };

export default async function Page({ searchParams }: PageProps<"/admin/topups/new/check">) {
  const query = await searchParams;
  const [business, reference] = [query.business, query.reference].map((v) => (typeof v === "string" ? v : ""));
  const amount = typeof query.amount === "string" ? parseNaira(query.amount) : null;
  if (!/^[0-9a-f-]{36}$/i.test(business) || !amount || !reference) redirect("/admin/topups/new");
  const [, [advertiser, balance, open]] = await staffPage("withdrawals.manage", (supabase) => Promise.all([
    supabase.from("advertisers").select("business_name, organizations(city)").eq("id", business).maybeSingle(),
    supabase.rpc("advertiser_balance", { p_advertiser_id: business }).maybeSingle(),
    supabase.from("funding_transactions").select("id, amount, provider_reference, wallets!inner(advertiser_id)")
      .eq("wallets.advertiser_id", business).eq("transaction_status", "pending").order("created_at"),
  ]));
  const failed = advertiser.error ?? balance.error ?? open.error;
  if (failed) throw new Error("Could not load the business", { cause: failed });
  if (!advertiser.data) notFound();
  const available = balance.data?.available ?? 0;
  const { business_name: name, organizations: place } = advertiser.data;
  return (
    <div className="space-y-6">
      <PageHeading title={`Add ${formatNaira(amount)} to ${name}?`} back={{ href: "/admin/topups", label: "top-ups" }}>
        They can spend it as soon as you add it.
      </PageHeading>
      {open.data!.length > 0 && (
        <Notice tone="wait" title="They also have an open request">
          <p>If this is the same transfer, confirm the request instead, so it is not added twice.</p>
          <ul>{open.data!.map((t) => (
            <li key={t.id}><Link href={`/admin/topups/${t.id}`} className="inline-flex min-h-11 items-center font-semibold underline">{formatNaira(t.amount)}, {t.provider_reference}</Link></li>
          ))}</ul>
        </Notice>
      )}
      <Facts items={[
        ["Business", <strong key="b" className="text-lg">{name}</strong>],
        ["City", place?.city],
        ["Amount", <strong key="a" className="text-lg tabular-nums">{formatNaira(amount)}</strong>],
        ["Bank reference", reference],
        ["Ready to spend now", formatNaira(available)],
        ["After this", formatNaira((Math.round(available * 100) + Math.round(amount * 100)) / 100)],
      ]} />
      <div className="flex flex-wrap gap-3">
        <Form action={addTopUp.bind(null, { business, amount, reference })} submit={`Add ${formatNaira(amount)}`}>
          <input type="hidden" name="key" value={randomUUID()} />
        </Form>
        <ButtonLink href={`/admin/topups/new?${new URLSearchParams({ business, amount: String(amount), reference })}`} kind="secondary">Change something</ButtonLink>
      </div>
    </div>
  );
}
