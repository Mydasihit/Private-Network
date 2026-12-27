import "server-only";
import { notFound, redirect } from "next/navigation";
import { requireAdvertiser, requireSession } from "@/lib/session";

type Supabase = Awaited<ReturnType<typeof requireSession>>["supabase"];
export type Campaign = Omit<NonNullable<Awaited<ReturnType<typeof loadCampaign>>>, "edit" | "editRejected">;
/** The fields of a running campaign that wait for review. Null means emptied. */
export type Changes = Partial<Record<"name" | "product_or_service" | "description" | "caption" | "call_to_action" | "destination_url" | "instructions" | "creative_asset_id", string | null>>;

export async function loadCampaign(supabase: Supabase, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const [campaign, summary] = await Promise.all([
    supabase.from("campaigns")
      .select(`*, advertisers(business_name), campaign_objectives(objective_type), campaign_audience_requirements(*),
        campaign_channels(*), campaign_creatives(is_primary, creative_assets(*)), campaign_status_history(*),
        campaign_edits(*), campaign_budgets(allocated_amount)`)
      .eq("id", id).maybeSingle(),
    supabase.rpc("campaign_summary", { p_campaign_id: id }).maybeSingle(),
  ]);
  if (campaign.error) throw new Error("Could not load the campaign", { cause: campaign.error });
  if (!campaign.data || !summary.data) return null;

  const link = async (asset: { storage_path: string | null } | null) =>
    asset?.storage_path ? (await supabase.storage.from("creatives").createSignedUrl(asset.storage_path, 3600)).data?.signedUrl ?? null : null;
  const edits = campaign.data.campaign_edits.toSorted((a, b) => b.created_at.localeCompare(a.created_at));
  const pending = edits.find((e) => e.edit_status === "pending") ?? null;
  const changes = (pending?.changes ?? {}) as Changes;
  const asset = campaign.data.campaign_creatives.find((c) => c.is_primary)?.creative_assets ?? null;
  const [previewUrl, newAsset] = await Promise.all([link(asset), changes.creative_asset_id
    ? supabase.from("creative_assets").select("*").eq("id", changes.creative_asset_id).maybeSingle().then(async ({ data }) => data && { asset: data, previewUrl: await link(data) })
    : null]);
  const requirements = campaign.data.campaign_audience_requirements;
  const current = {
    ...campaign.data,
    summary: summary.data,
    asset,
    previewUrl,
    objective: campaign.data.campaign_objectives[0]?.objective_type ?? "",
    instructions: (campaign.data.campaign_channels[0]?.channel_requirements as { instructions?: string } | undefined)?.instructions ?? "",
    audience: (type: string) => requirements.filter((r) => r.requirement_type === type).map((r) => r.requirement_value),
    /** Not approved yet, so everything can change freely. */
    editable: ["draft", "rejected"].includes(campaign.data.campaign_status),
    /** Approved. Changes to what people see wait for our review. */
    live: ["scheduled", "active", "paused"].includes(campaign.data.campaign_status),
  };
  return {
    ...current,
    /** What the business last asked for: `campaign` is the campaign as it would be after approval. */
    edit: pending && { id: pending.id, version: pending.version, changes, campaign: { ...current, ...changes, ...newAsset } as typeof current },
    /** Our reason, when their latest changes were turned down. */
    editRejected: edits[0]?.edit_status === "rejected" ? edits[0].reason : null,
  };
}

export async function requireCampaign(params: Promise<{ id: string }>) {
  const [session, { id }] = await Promise.all([requireAdvertiser(), params]);
  const campaign = await loadCampaign(session.supabase, id);
  if (!campaign || campaign.advertiser_id !== session.advertiser.id) notFound();
  return { ...session, campaign };
}

/** For the edit pages. `form` holds what to fill in: the changes waiting for review, or else the campaign itself. */
export async function requireEditable(params: Promise<{ id: string }>) {
  const result = await requireCampaign(params);
  const { campaign } = result;
  if (!campaign.editable && !campaign.live) redirect(`/advertiser/campaigns/${campaign.id}`);
  return { ...result, form: campaign.edit?.campaign ?? campaign };
}
