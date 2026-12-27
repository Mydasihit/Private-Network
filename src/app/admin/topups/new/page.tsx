import type { Metadata } from "next";
import { Form, SelectField, TextField } from "@/components/form";
import { Notice, PageHeading } from "@/components/ui";
import { checkTopUp } from "@/features/funding/actions";
import { staffPage } from "@/lib/session";

export const metadata: Metadata = { title: "Add a top-up" };

export default async function Page({ searchParams }: PageProps<"/admin/topups/new">) {
  const typed = await searchParams;
  const before = (key: string) => (typeof typed[key] === "string" ? typed[key] : undefined);
  const [{ advertiser: own }, { data, error }] = await staffPage("withdrawals.manage", (supabase) =>
    supabase.from("advertisers").select("id, business_name, organizations(city)").eq("verification_status", "verified").order("business_name").limit(1000));
  if (error) throw new Error("Could not load businesses", { cause: error });
  const mine = data.find((a) => a.id === own?.id);
  const names = data.map((a) => a.business_name);
  const options = data.filter((a) => a !== mine).map((a) => ({
    value: a.id,
    label: [a.business_name, a.organizations?.city, names.filter((n) => n === a.business_name).length > 1 && a.id.slice(0, 6)].filter(Boolean).join(", "),
  }));
  return (
    <div className="space-y-6">
      <PageHeading title="Add a top-up" back={{ href: "/admin/topups", label: "top-ups" }}>
        Check that the transfer is in the bank first. You will see the details once more before the money is added.
      </PageHeading>
      {mine && <Notice tone="wait" title={`You cannot add money to ${mine.business_name}`}>It is your own business, so another administrator has to do it.</Notice>}
      {options.length === 0 ? <p className="text-muted">There is no verified business to top up yet.</p> : (
        <Form action={checkTopUp} submit="Continue">
          <SelectField name="business" label="Business" hint="Only verified businesses are listed." options={options} initial={before("business")} />
          <TextField name="amount" label="Amount that arrived, in naira" inputMode="numeric" initial={before("amount")} />
          <TextField name="reference" label="Bank reference" hint="From the statement or the credit alert. It stops the same transfer being added twice." maxLength={100} initial={before("reference")} />
        </Form>
      )}
    </div>
  );
}
