import type { Metadata } from "next";
import { Form, SelectField, TextField } from "@/components/form";
import { Notice, PageHeading } from "@/components/ui";
import { saveBank } from "@/features/finance/actions";
import { requireOnboarded } from "@/features/placements/data";
import { BANKS } from "@/lib/options";

export const metadata: Metadata = { title: "Bank account" };

export default async function Page() {
  const { profile } = await requireOnboarded();
  return (
    <div className="space-y-6">
      <PageHeading title="Bank account" back={{ href: "/publisher/earnings", label: "earnings" }}>
        It must be in your own name, {profile.full_name}. We keep only the last four digits.
      </PageHeading>
      <Notice tone="wait" title="Test mode">Nothing is checked with a bank yet, and nothing real is paid.</Notice>
      <Form action={saveBank} submit="Save">
        <SelectField name="bank" label="Bank" options={BANKS.map((b) => ({ value: b, label: b }))} />
        <TextField name="number" label="Account number" inputMode="numeric" maxLength={12} autoComplete="off" />
        <TextField name="account_name" label="Name on the account" initial={profile.full_name} />
      </Form>
    </div>
  );
}
