import type { Metadata } from "next";
import { CheckField, Form, TextArea, TextField } from "@/components/form";
import { PageHeading } from "@/components/ui";
import { UploadField } from "@/components/upload-field";
import { createUpload, saveCampaignContent } from "@/features/campaigns/actions";
import { requireDraft } from "@/features/campaigns/data";
import { CreativePreview } from "@/features/campaigns/view";

export const metadata: Metadata = { title: "What people share" };

export default async function Page({ params }: PageProps<"/advertiser/campaigns/[id]/content">) {
  const { campaign } = await requireDraft(params);
  return (
    <>
      <PageHeading title="What people share" back={{ href: `/advertiser/campaigns/${campaign.id}`, label: "campaign" }}>
        People post this on their WhatsApp Status, with their own link to your page.
      </PageHeading>
      {campaign.asset && <div className="mb-6"><CreativePreview campaign={campaign} /></div>}
      <Form action={saveCampaignContent.bind(null, campaign.id)} submit="Save">
        <UploadField label={Boolean(campaign.asset) ? "Replace the image or video" : "Image or video"} optional={Boolean(campaign.asset)}
          hint="JPG, PNG, WebP or MP4, up to 16 MB. Upright fits a Status best."
          accept="image/jpeg,image/png,image/webp,video/mp4" megabytes={16} shrinkImages start={createUpload} />
        <TextArea name="caption" label="Words to share" initial={campaign.caption} maxLength={600} />
        <TextField name="call_to_action" label="Call to action" hint="For example: Order on WhatsApp." optional initial={campaign.call_to_action} maxLength={60} />
        <TextField name="destination_url" label="Web page to open" initial={campaign.destination_url} inputMode="url" />
        <TextArea name="instructions" label="Instructions for people sharing" optional initial={campaign.instructions} maxLength={500} />
        <CheckField name="rights">I own this content or have permission to use it in adverts.</CheckField>
      </Form>
    </>
  );
}
