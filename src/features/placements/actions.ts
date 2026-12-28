"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { databaseMessage, failure, type FormState } from "@/lib/form";
import { requireStaff } from "@/lib/session";
import { loadFeed, requireOnboarded, type Filter } from "./data";

export async function moreCampaigns(offset: number, { search, category }: Filter) {
  const { supabase } = await requireOnboarded();
  return loadFeed(supabase, Math.max(0, Math.trunc(offset) || 0), {
    search: search ? String(search).slice(0, 60) : undefined, category: category ? String(category).slice(0, 60) : undefined,
  });
}

export async function respond(id: string, action: "save" | "unsave" | "decline" | "undo_decline"): Promise<{ error?: string }> {
  const { supabase } = await requireOnboarded();
  const { error } = await supabase.rpc("respond_to_opportunity", { p_opportunity_id: id, p_action: action });
  return error ? { error: databaseMessage(error) } : {};
}

export async function declineCampaign(id: string, previous: FormState, form: FormData): Promise<FormState> {
  const { error } = await respond(id, "decline");
  if (error) return failure(previous, form, error);
  redirect("/publisher/feed");
}

export async function acceptCampaign(id: string, reward: number, clickPay: number | null, previous: FormState, form: FormData): Promise<FormState> {
  const { supabase } = await requireOnboarded();
  const { data, error } = await supabase.rpc("accept_opportunity", { p_opportunity_id: id, p_expected_reward: reward, p_expected_click_pay: clickPay ?? undefined, p_creative_asset_id: String(form.get("file") ?? "") || undefined });
  if (error) return failure(previous, form, databaseMessage(error));
  redirect(`/publisher/posts/${data}`);
}

export async function markPosted(id: string, previous: FormState, form: FormData): Promise<FormState> {
  const { supabase } = await requireOnboarded();
  const { error } = await supabase.rpc("mark_posted", { p_placement_id: id });
  if (error) return failure(previous, form, databaseMessage(error));
  revalidatePath(`/publisher/posts/${id}`);
  return { attempt: previous.attempt + 1 };
}

export async function cancelPlacement(id: string, previous: FormState, form: FormData): Promise<FormState> {
  const { supabase } = await requireOnboarded();
  const { error } = await supabase.rpc("cancel_placement", { p_placement_id: id });
  if (error) return failure(previous, form, databaseMessage(error));
  redirect("/publisher/posts");
}

const EXTENSIONS: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

export async function createProofUpload(type: string): Promise<{ path: string; url: string } | { error: string }> {
  const { supabase, publisher } = await requireOnboarded();
  const extension = EXTENSIONS[type];
  if (!extension) return { error: "Use a JPG, PNG or WebP screenshot." };
  const path = `${publisher.id}/${randomUUID()}.${extension}`;
  const { data, error } = await supabase.storage.from("evidence").createSignedUploadUrl(path);
  if (error) {
    console.error("Could not start an upload", error.message);
    return { error: "The upload could not start. Try again." };
  }
  return { path, url: data.signedUrl };
}

export async function submitProof(id: string, previous: FormState, form: FormData): Promise<FormState> {
  const { supabase } = await requireOnboarded();
  const path = String(form.get("storage_path") ?? "");
  const views = String(form.get("views") ?? "").replace(/[,\s]/g, "");
  if (!/^\d{1,7}$/.test(views)) return failure(previous, form, undefined, { views: "Enter the number your Status shows, like 85." });
  if (!path) return failure(previous, form, "Choose your screenshot first.");
  const { error } = await supabase.rpc("submit_evidence", { p_placement_id: id, p_storage_path: path, p_views: Number(views) });
  if (error) return failure(previous, form, databaseMessage(error));
  revalidatePath(`/publisher/posts/${id}`);
  return { attempt: previous.attempt + 1 };
}

export async function reviewPlacement(
  id: string, decision: "approved" | "rejected" | "revision_requested", previous: FormState, form: FormData,
): Promise<FormState> {
  const { supabase } = await requireStaff("placements.review");
  const field = `note_${decision}`;
  const note = String(form.get(field) ?? "").trim();
  if (decision !== "approved" && !note) return failure(previous, form, undefined, { [field]: "Give a reason so they know what went wrong." });
  const { error } = await supabase.rpc("review_placement", { p_placement_id: id, p_decision: decision, p_note: note });
  if (error) return failure(previous, form, databaseMessage(error));
  redirect(`/admin/placements?done=${decision}`);
}

export async function reviewClicks(id: string, approve: boolean, previous: FormState, form: FormData): Promise<FormState> {
  const { supabase } = await requireStaff("placements.review");
  const note = String(form.get("clicks_note") ?? "").trim();
  if (!approve && !note) return failure(previous, form, undefined, { clicks_note: "Give a reason so they know what went wrong." });
  const { error } = await supabase.rpc("review_clicks", { p_placement_id: id, p_approve: approve, p_note: note || undefined });
  if (error) return failure(previous, form, databaseMessage(error));
  redirect(`/admin/placements?done=clicks_${approve ? "paid" : "refused"}`);
}

export async function setMatch(campaign: string, publisher: string, add: boolean, previous: FormState, form: FormData): Promise<FormState> {
  const { supabase } = await requireStaff("matching.manage");
  const { error } = await supabase.rpc("set_campaign_match", { p_campaign_id: campaign, p_publisher_id: publisher, p_add: add });
  if (error) return failure(previous, form, databaseMessage(error));
  revalidatePath(`/admin/campaigns/${campaign}/people`);
  return { attempt: previous.attempt + 1 };
}
