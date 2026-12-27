import type { Metadata } from "next";
import { CheckField, Form, TextArea, TextField } from "@/components/form";
import { PageHeading } from "@/components/ui";
import { UploadField } from "@/components/upload-field";
import { createUpload, saveCampaignContent } from "@/features/campaigns/actions";
import { requireEditable } from "@/features/campaigns/data";
import { CreativePreview } from "@/features/campaigns/view";

export const metadata: Metadata = { title: "What people share" };

export default async function Page({ params }: PageProps<"/advertiser/campaigns/[id]/content">) {
  const { campaign, form } = await requireEditable(params);
  return (
    <>
      <PageHeading title="What people share" back={{ href: `/advertiser/campaigns/${campaign.id}`, label: "campaign" }}>
        People post this on their WhatsApp Status, with their own link to your page.{campaign.live && " We check changes first. The approved version keeps running until then, and people who already accepted keep theirs."}
      </PageHeading>
      {campaign.asset && <div className="mb-6"><CreativePreview campaign={form} /></div>}
      <Form action={saveCampaignContent.bind(null, campaign.id)} submit={campaign.live ? "Send for review" : "Save"}>
        <UploadField label={Boolean(campaign.asset) ? "Replace the image or video" : "Image or video"} optional={Boolean(campaign.asset)}
          hint="JPG, PNG, WebP or MP4, up to 16 MB. Upright fits a Status best."
          accept="image/jpeg,image/png,image/webp,video/mp4" megabytes={16} shrinkImages start={createUpload} />
        <TextArea name="caption" label="Words to share" initial={form.caption} maxLength={600} />
        <TextField name="call_to_action" label="Call to action" hint="For example: Order on WhatsApp." optional initial={form.call_to_action} maxLength={60} />
        <TextField name="destination_url" label="Web page to open" initial={form.destination_url} inputMode="url" />
        <TextArea name="instructions" label="Instructions for people sharing" optional initial={form.instructions} maxLength={500} />
        <CheckField name="rights">I own this content or have permission to use it in adverts.</CheckField>
      </Form>
    </>
  );
}
