import type { Metadata } from "next";
import { ChoiceField, Form, SelectField, TextField } from "@/components/form";
import { Notice, PageHeading } from "@/components/ui";
import { saveDetails } from "@/features/publisher/actions";
import { EMPLOYMENT, GENDERS, INTERESTS, LANGUAGES, stateOptions } from "@/lib/options";
import { requirePublisher } from "@/lib/session";

export const metadata: Metadata = { title: "About you" };

export default async function Page() {
  const { supabase, profile, publisher } = await requirePublisher();
  const { data, error } = await supabase.from("publisher_biodata").select("*").eq("publisher_id", publisher.id).single();
  if (error) throw new Error("Could not load your details", { cause: error });
  return (
    <>
      <PageHeading title="About you" back={{ href: "/publisher", label: "profile" }}>
        Businesses never see your name, phone number or date of birth.
      </PageHeading>
      {publisher.verification_status === "verified" && (
        <div className="mb-6"><Notice tone="wait">Changing your name or date of birth means we have to verify you again.</Notice></div>
      )}
      <Form action={saveDetails} submit="Save">
        <TextField name="full_name" label="Full name" hint="It must match your bank account so we can pay you." initial={profile.full_name} autoComplete="name" />
        <TextField name="phone" label="Phone number" initial={profile.phone} type="tel" inputMode="tel" autoComplete="tel" />
        <TextField name="date_of_birth" label="Date of birth" hint="You must be 18 or older." initial={data.date_of_birth} type="date" autoComplete="bday" />
        <SelectField name="gender" label="Gender" optional initial={data.gender} options={GENDERS} />
        <SelectField name="state" label="State" initial={data.state} options={stateOptions} />
        <TextField name="city" label="City or town" initial={data.city} />
        <TextField name="area" label="Area" optional initial={data.area} />
        <TextField name="occupation" label="What you do" hint="For example: teacher, trader, student." initial={data.occupation} />
        <SelectField name="employment_status" label="Work situation" optional initial={data.employment_status} options={EMPLOYMENT} />
        <TextField name="industry" label="Industry" optional initial={data.industry} />
        <TextField name="institution" label="School or workplace" optional initial={data.institution} />
        <ChoiceField name="interests" label="Your interests" initial={data.interests as string[]} options={INTERESTS} />
        <ChoiceField name="languages" label="Languages you speak" optional initial={data.languages as string[]} options={LANGUAGES} />
      </Form>
    </>
  );
}
