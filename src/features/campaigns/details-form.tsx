import { Form, SelectField, TextArea, TextField } from "@/components/form";
import { formatDate } from "@/lib/format";
import { OBJECTIVES } from "@/lib/options";
import { saveCampaignDetails } from "./actions";
import type { Campaign } from "./data";

export function DetailsForm({ campaign }: { campaign?: Campaign }) {
  const started = campaign?.live && campaign.campaign_status !== "scheduled";
  return (
    <Form action={saveCampaignDetails.bind(null, campaign?.id ?? null)} submit={campaign?.live ? "Save changes" : "Save"}>
      <TextField name="name" label="Campaign name" hint="People who share will see this." initial={campaign?.name} maxLength={80} />
      <TextField name="product" label="Product or service" initial={campaign?.product_or_service} maxLength={120} />
      <TextArea name="description" label="Describe the offer" initial={campaign?.description} maxLength={500} />
      <SelectField name="objective" label="What do you want most?" initial={campaign?.objective}
        options={Object.entries(OBJECTIVES).map(([value, label]) => ({ value, label }))} />
      {started
        ? <><input type="hidden" name="start_date" value={campaign.start_date ?? ""} /><p>Started on <strong>{formatDate(campaign.start_date!)}</strong></p></>
        : <TextField name="start_date" label="Start date" type="date" initial={campaign?.start_date} />}
      <TextField name="end_date" label="End date" type="date" initial={campaign?.end_date} />
    </Form>
  );
}
