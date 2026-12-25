import "server-only";
import { notFound, redirect } from "next/navigation";
import { requireAdvertiser, requireSession } from "@/lib/session";

type Supabase = Awaited<ReturnType<typeof requireSession>>["supabase"];
export type Campaign = NonNullable<Awaited<ReturnType<typeof loadCampaign>>>;

export async function loadCampaign(supabase: Supabase, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const [campaign, summary] = await Promise.all([
    supabase.from("campaigns")
      .select(`*, advertisers(business_name), campaign_objectives(objective_type), campaign_audience_requirements(*),
        campaign_channels(*), campaign_creatives(creative_assets(*)), campaign_status_history(*)`)
      .eq("id", id).maybeSingle(),
    supabase.rpc("campaign_summary", { p_campaign_id: id }).maybeSingle(),
  ]);
  if (campaign.error) throw new Error("Could not load the campaign", { cause: campaign.error });
  if (!campaign.data || !summary.data) return null;

  const asset = campaign.data.campaign_creatives[0]?.creative_assets ?? null;
  let previewUrl: string | null = null;
  if (asset?.storage_path) {
    const { data } = await supabase.storage.from("creatives").createSignedUrl(asset.storage_path, 3600);
    previewUrl = data?.signedUrl ?? null;
  }
  const requirements = campaign.data.campaign_audience_requirements;
  return {
    ...campaign.data,
    summary: summary.data,
    asset,
    previewUrl,
    objective: campaign.data.campaign_objectives[0]?.objective_type ?? "",
    instructions: (campaign.data.campaign_channels[0]?.channel_requirements as { instructions?: string } | undefined)?.instructions ?? "",
    audience: (type: string) => requirements.filter((r) => r.requirement_type === type).map((r) => r.requirement_value),
    editable: ["draft", "rejected"].includes(campaign.data.campaign_status),
  };
}

export async function requireCampaign(params: Promise<{ id: string }>) {
  const [session, { id }] = await Promise.all([requireAdvertiser(), params]);
  const campaign = await loadCampaign(session.supabase, id);
  if (!campaign || campaign.advertiser_id !== session.advertiser.id) notFound();
  return { ...session, campaign };
}

/** For the edit pages, which only make sense before a campaign is sent. */
export async function requireDraft(params: Promise<{ id: string }>) {
  const result = await requireCampaign(params);
  if (!result.campaign.editable) redirect(`/advertiser/campaigns/${result.campaign.id}`);
  return result;
}
