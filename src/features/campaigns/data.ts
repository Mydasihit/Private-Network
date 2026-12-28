import "server-only";
import { notFound, redirect } from "next/navigation";
import { signedUrls } from "@/features/placements/data";
import type { Database } from "@/lib/database.types";
import { requireAdvertiser, requireSession } from "@/lib/session";

type Supabase = Awaited<ReturnType<typeof requireSession>>["supabase"];
export type Campaign = Omit<NonNullable<Awaited<ReturnType<typeof loadCampaign>>>, "edit" | "editRejected">;
/** The fields of a running campaign that wait for review. Null means emptied. */
export type Changes = Partial<Record<"name" | "product_or_service" | "description" | "caption" | "call_to_action" | "destination_url" | "instructions" | "content_format", string | null>> & { creative_asset_ids?: string[] };
type Asset = Database["public"]["Tables"]["creative_assets"]["Row"];

export async function loadCampaign(supabase: Supabase, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const [campaign, summary] = await Promise.all([
    supabase.from("campaigns")
      .select(`*, advertisers(business_name), campaign_objectives(objective_type), campaign_audience_requirements(*),
        campaign_channels(*), campaign_creatives(is_current, position, creative_assets(*)), campaign_status_history(*),
        campaign_edits(*), campaign_budgets(allocated_amount)`)
      .eq("id", id).maybeSingle(),
    supabase.rpc("campaign_summary", { p_campaign_id: id }).maybeSingle(),
  ]);
  if (campaign.error) throw new Error("Could not load the campaign", { cause: campaign.error });
  if (!campaign.data || !summary.data) return null;

  const edits = campaign.data.campaign_edits.toSorted((a, b) => b.created_at.localeCompare(a.created_at));
  const pending = edits.find((e) => e.edit_status === "pending") ?? null;
  const changes = (pending?.changes ?? {}) as Changes;
  const assets = campaign.data.campaign_creatives.filter((c) => c.is_current).toSorted((a, b) => a.position - b.position).map((c) => c.creative_assets);
  const wanted = changes.creative_asset_ids;
  const found = wanted ? await supabase.from("creative_assets").select("*").in("id", wanted) : null;
  if (found?.error) throw new Error("Could not load the new files", { cause: found.error });
  const newAssets = wanted?.flatMap((id) => found!.data.find((a) => a.id === id) ?? []);
  const urls = await signedUrls(supabase, "creatives", [...assets, ...(newAssets ?? [])].flatMap((a) => a.storage_path ?? []));
  const withUrls = (list: Asset[]) => list.map((a) => ({ id: a.id, path: a.storage_path!, video: a.asset_type === "video", url: urls.get(a.storage_path!) ?? null }));
  const requirements = campaign.data.campaign_audience_requirements;
  const current = {
    ...campaign.data,
    summary: summary.data,
    /** What people can post. The first one is the cover. */
    files: withUrls(assets),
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
    edit: pending && { id: pending.id, version: pending.version, changes, campaign: { ...current, ...changes, ...(newAssets && { files: withUrls(newAssets) }) } as typeof current },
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
