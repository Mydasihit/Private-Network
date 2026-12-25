import { randomUUID } from "node:crypto";
import type { Metadata } from "next";
import { Form, SelectField, TextField } from "@/components/form";
import { PageHeading } from "@/components/ui";
import { recordRefund } from "@/features/finance/actions";
import { requireStaff } from "@/lib/session";

export const metadata: Metadata = { title: "Record a refund" };

export default async function Page() {
  const { supabase } = await requireStaff("withdrawals.manage");
  const { data, error } = await supabase.from("wallets").select("advertiser_id, advertisers!inner(business_name)").order("created_at", { ascending: false }).limit(500);
  if (error) throw new Error("Could not load businesses", { cause: error });
  const options = data.map((w) => ({ value: w.advertiser_id!, label: `${w.advertisers.business_name} (${w.advertiser_id!.slice(0, 6)})` })).sort((a, b) => a.label.localeCompare(b.label));
  return (
    <>
      <PageHeading title="Record a refund" back={{ href: "/admin/money", label: "money" }}>
        Send the money from the bank first. This takes it out of the business&apos;s balance and keeps the reference. It does not send anything.
      </PageHeading>
      <Form action={recordRefund} submit="Record refund">
        <input type="hidden" name="key" value={randomUUID()} />
        <SelectField name="advertiser" label="Business" options={options} />
        <TextField name="amount" label="Amount sent, in naira" inputMode="numeric" />
        <TextField name="reference" label="Bank reference" maxLength={100} />
      </Form>
    </>
  );
}
