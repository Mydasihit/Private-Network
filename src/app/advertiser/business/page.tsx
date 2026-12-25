import type { Metadata } from "next";
import { Consent } from "@/components/consent";
import { Form, SelectField, TextField } from "@/components/form";
import { Notice, PageHeading } from "@/components/ui";
import { saveBusiness } from "@/features/advertiser/actions";
import { industryOptions, stateOptions } from "@/lib/options";
import { requireSession } from "@/lib/session";

export const metadata: Metadata = { title: "Business details" };

export default async function Page() {
  const { supabase, advertiser, organization } = await requireSession();
  return (
    <>
      <PageHeading title={advertiser ? "Business details" : "Add your business"}
        back={advertiser ? { href: "/advertiser", label: "business" } : { href: "/start", label: "start" }}>
        {advertiser ? undefined : "We check every business before its first campaign."}
      </PageHeading>
      {advertiser?.verification_status === "verified" && (
        <div className="mb-6"><Notice tone="wait">Changing the name or registration number means we have to verify the business again.</Notice></div>
      )}
      <Form action={saveBusiness} submit={advertiser?.verification_status === "rejected" ? "Send again" : advertiser ? "Save" : "Send for review"}>
        <TextField name="business_name" label="Business name" initial={advertiser?.business_name} autoComplete="organization" />
        <SelectField name="industry" label="Industry" initial={advertiser?.industry} options={industryOptions} />
        <SelectField name="state" label="State" initial={organization?.state} options={stateOptions} />
        <TextField name="city" label="City or town" initial={organization?.city} />
        <TextField name="website" label="Website" optional initial={advertiser?.website_url} inputMode="url" autoComplete="url" />
        <TextField name="registration_number" label="CAC registration number" hint="Adding it makes review quicker." optional initial={organization?.registration_number} />
        {!advertiser && <Consent supabase={supabase} />}
      </Form>
    </>
  );
}
