import type { Metadata } from "next";
import { ChoiceField, Form, TextField } from "@/components/form";
import { PageHeading } from "@/components/ui";
import { saveAudience } from "@/features/publisher/actions";
import { AGE_RANGES, COMMUNITIES, INTERESTS, STATES } from "@/lib/options";
import { requirePublisher } from "@/lib/session";

export const metadata: Metadata = { title: "Your audience" };

export default async function Page() {
  const { supabase, publisher } = await requirePublisher();
  const { data, error } = await supabase
    .from("audience_profiles").select("*, audience_segments(segment_type, segment_value)")
    .eq("publisher_id", publisher.id).is("effective_to", null).maybeSingle();
  if (error) throw new Error("Could not load your audience", { cause: error });
  const chosen = (type: string) =>
    data?.audience_segments.filter((s) => s.segment_type === type).map((s) => s.segment_value) ?? [];
  return (
    <>
      <PageHeading title="Your audience" back={{ href: "/publisher", label: "profile" }}>
        Your best guess is fine. We never ask for your contact list.
      </PageHeading>
      <Form action={saveAudience} submit="Save">
        <TextField name="estimated_size" label="How many people can see your posts?" hint="Add up your contacts and followers." initial={data?.estimated_audience_size} inputMode="numeric" />
        <TextField name="typical_views" label="Views on a usual WhatsApp Status" optional initial={data?.typical_status_views} inputMode="numeric" />
        <ChoiceField name="age_ranges" label="How old are most of them?" initial={chosen("age_range")} options={AGE_RANGES} />
        <ChoiceField name="interests" label="What are they into?" optional initial={chosen("interest")} options={INTERESTS} />
        <ChoiceField name="communities" label="How do you know them?" optional initial={chosen("community")} options={COMMUNITIES} />
        <ChoiceField name="locations" label="Where do most of them live?" initial={chosen("location")} options={STATES} />
      </Form>
    </>
  );
}
