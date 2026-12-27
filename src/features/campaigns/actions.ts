"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { databaseMessage, failure, fieldErrors, type FormState } from "@/lib/form";
import { formatNaira } from "@/lib/format";
import { AGE_RANGES, COMMUNITIES, INTERESTS, OBJECTIVES, STATES } from "@/lib/options";
import { requireAdvertiser, requireStaff } from "@/lib/session";

const back = (id: string, saved = "") => `/advertiser/campaigns/${id}${saved && `?saved=${saved}`}`;
const date = (message: string) => z.union([z.literal(""), z.iso.date(message)]);

const detailsSchema = z.object({
  name: z.string().trim().min(3, "Use at least 3 characters.").max(80, "Use 80 characters or fewer."),
  product: z.string().trim().max(120, "Use 120 characters or fewer."),
  description: z.string().trim().max(500, "Use 500 characters or fewer."),
  objective: z.enum(Object.keys(OBJECTIVES) as [string, ...string[]], "Choose one."),
  start_date: date("Choose a date."),
  end_date: date("Choose a date."),
}).refine((d) => !d.start_date || !d.end_date || d.end_date >= d.start_date, {
  path: ["end_date"], message: "This cannot be before the start date.",
});

export async function saveCampaignDetails(id: string | null, previous: FormState, form: FormData): Promise<FormState> {
  const { supabase, advertiser } = await requireAdvertiser();
  const parsed = detailsSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return failure(previous, form, undefined, fieldErrors(parsed.error));
  const d = parsed.data;
  const { data, error } = await supabase.rpc("save_campaign_details", {
    // Empty values are null in the database; the generated types do not show nullable arguments.
    p_advertiser_id: advertiser.id, p_campaign_id: id as string, p_name: d.name, p_product: d.product,
    p_description: d.description, p_objective: d.objective,
    p_start_date: (d.start_date || null) as string, p_end_date: (d.end_date || null) as string,
  });
  if (error) return failure(previous, form, databaseMessage(error));
  redirect(back(data, "1"));
}

export async function saveCampaignAudience(id: string, previous: FormState, form: FormData): Promise<FormState> {
  const { supabase } = await requireAdvertiser();
  const pick = (name: string, type: string, options: string[]) =>
    form.getAll(name).map(String).filter((v) => options.includes(v)).map((value) => ({ type, value }));
  const segments = [
    ...pick("locations", "location", STATES), ...pick("age_ranges", "age_range", AGE_RANGES),
    ...pick("interests", "interest", INTERESTS), ...pick("communities", "community", COMMUNITIES),
  ];
  const { error } = await supabase.rpc("save_campaign_audience", { p_campaign_id: id, p_segments: segments });
  if (error) return failure(previous, form, databaseMessage(error));
  redirect(back(id, "1"));
}

const EXTENSIONS: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "video/mp4": "mp4" };

/** A one-time address the phone uploads to directly, so large files skip our server. */
export async function createUpload(type: string): Promise<{ path: string; url: string } | { error: string }> {
  const { supabase, advertiser } = await requireAdvertiser();
  const extension = EXTENSIONS[type];
  if (!extension) return { error: "Use a JPG, PNG or WebP image, or an MP4 video." };
  const path = `${advertiser.id}/${randomUUID()}.${extension}`;
  const { data, error } = await supabase.storage.from("creatives").createSignedUploadUrl(path);
  if (error) {
    console.error("Could not start an upload", error.message);
    return { error: "The upload could not start. Try again." };
  }
  return { path, url: data.signedUrl };
}

const filesSchema = z.string().transform((text, context) => {
  try { return JSON.parse(text); } catch { context.addIssue("Not a list"); return z.NEVER; }
}).pipe(z.array(z.object({ path: z.string().max(200) })));

export async function saveCampaignContent(id: string, previous: FormState, form: FormData): Promise<FormState> {
  const { supabase } = await requireAdvertiser();
  const typed = String(form.get("destination_url") ?? "").trim();
  const url = typed && !/^[a-z][a-z0-9+.-]*:/i.test(typed) ? `https://${typed}` : typed;
  const errors: Record<string, string> = {};
  const files = filesSchema.safeParse(form.get("files"));
  if (!files.success) errors.files = "Add your images or videos again.";
  else if (!files.data.length) errors.files = "Add an image or video.";
  if (!String(form.get("caption") ?? "").trim()) errors.caption = "Write the words people will share.";
  if (!z.url({ protocol: /^https$/, hostname: z.regexes.domain }).safeParse(url).success) {
    errors.destination_url = "Enter a secure web page, like example.com/offer.";
  }
  if (form.get("rights") !== "on") errors.rights = "Confirm this to continue.";
  if (Object.keys(errors).length) return failure(previous, form, undefined, errors);
  const { error } = await supabase.rpc("save_campaign_content", {
    p_campaign_id: id, p_files: files.data!.map((f) => f.path),
    p_caption: String(form.get("caption")), p_call_to_action: String(form.get("call_to_action") ?? ""),
    p_destination_url: url, p_instructions: String(form.get("instructions") ?? ""), p_rights_confirmed: true,
  });
  if (error) return failure(previous, form, databaseMessage(error));
  redirect(back(id, "1"));
}

function readBudget(form: FormData) {
  const reward = String(form.get("reward") ?? "").replace(/[₦,\s]/g, "");
  const placements = String(form.get("placements") ?? "").replace(/[,\s]/g, "");
  const errors: Record<string, string> = {};
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(reward)) errors.reward = "Enter an amount in naira, like 300.";
  if (!/^\d{1,6}$/.test(placements)) errors.placements = "Enter a number, like 50.";
  return { reward: Number(reward), placements: Number(placements), errors: Object.keys(errors).length ? errors : null };
}

export async function saveCampaignBudget(id: string, previous: FormState, form: FormData): Promise<FormState> {
  const { supabase } = await requireAdvertiser();
  const { reward, placements, errors } = readBudget(form);
  if (errors) return failure(previous, form, undefined, errors);
  const { error } = await supabase.rpc("save_campaign_budget", { p_campaign_id: id, p_reward: reward, p_placements: placements });
  if (error) return failure(previous, form, databaseMessage(error));
  redirect(back(id, "1"));
}

/** For a running campaign: checks the numbers, then shows what the change costs before any money moves. */
export async function checkRunningBudget(id: string, previous: FormState, form: FormData): Promise<FormState> {
  const { supabase } = await requireAdvertiser();
  const { reward, placements, errors } = readBudget(form);
  if (errors) return failure(previous, form, undefined, errors);
  const { data, error } = await supabase.rpc("preview_running_budget", { p_campaign_id: id, p_reward: reward, p_placements: placements }).single();
  if (error) return failure(previous, form, databaseMessage(error));
  if (placements < data.taken) return failure(previous, form, undefined, { placements: `${data.taken} people have already accepted, so this cannot be lower.` });
  redirect(`/advertiser/campaigns/${id}/budget?reward=${reward}&people=${placements}`);
}

export async function changeRunningBudget(id: string, reward: number, people: number, change: number, previous: FormState, form: FormData): Promise<FormState> {
  const { supabase } = await requireAdvertiser();
  const { error } = await supabase.rpc("change_running_budget", { p_campaign_id: id, p_reward: reward, p_placements: people, p_expected_change: change });
  if (error) return failure(previous, form, databaseMessage(error));
  revalidatePath("/advertiser", "layout");
  redirect(back(id, "1"));
}

export async function withdrawEdit(id: string, previous: FormState, form: FormData): Promise<FormState> {
  const { supabase } = await requireAdvertiser();
  const { error } = await supabase.rpc("withdraw_campaign_edit", { p_campaign_id: id });
  if (error) return failure(previous, form, databaseMessage(error));
  redirect(back(id));
}

export async function decideEdit(edit: string, version: number, approve: boolean, previous: FormState, form: FormData): Promise<FormState> {
  const { supabase } = await requireStaff("campaigns.review");
  const reason = String(form.get("edit_reason") ?? "").trim();
  if (!approve && !reason) return failure(previous, form, undefined, { edit_reason: "Give a reason so they know what to fix." });
  const { error } = await supabase.rpc("decide_campaign_edit", { p_edit_id: edit, p_version: version, p_approve: approve, p_reason: reason });
  if (error) return failure(previous, form, databaseMessage(error));
  redirect(`/admin/campaigns?done=edit_${approve ? "approved" : "rejected"}`);
}

export async function submitCampaign(id: string, total: number, previous: FormState, form: FormData): Promise<FormState> {
  const { supabase } = await requireAdvertiser();
  const { error } = await supabase.rpc("submit_campaign", { p_campaign_id: id, p_expected_total: total });
  if (error) return failure(previous, form, databaseMessage(error));
  revalidatePath("/advertiser", "layout"); // The header shows the balance this just used.
  redirect(back(id));
}

export async function setPaused(id: string, pause: boolean, previous: FormState, form: FormData): Promise<FormState> {
  const { supabase } = await requireAdvertiser();
  const { error } = await supabase.rpc("set_campaign_paused", { p_campaign_id: id, p_pause: pause });
  if (error) return failure(previous, form, databaseMessage(error));
  redirect(back(id));
}

export async function cancelCampaign(id: string, previous: FormState, form: FormData): Promise<FormState> {
  const { supabase } = await requireAdvertiser();
  if (form.get("sure") !== "on") return failure(previous, form, undefined, { sure: "Tick this to cancel." });
  const { data, error } = await supabase.rpc("cancel_campaign", { p_campaign_id: id });
  if (error) return failure(previous, form, databaseMessage(error));
  redirect(`${back(id)}?returned=${encodeURIComponent(formatNaira(data))}`);
}

export async function decideCampaign(id: string, approve: boolean, previous: FormState, form: FormData): Promise<FormState> {
  const { supabase } = await requireStaff("campaigns.review");
  const reason = String(form.get("reason") ?? "").trim();
  if (!approve && !reason) return failure(previous, form, undefined, { reason: "Give a reason so they know what to fix." });
  const { error } = await supabase.rpc("decide_campaign", { p_campaign_id: id, p_approve: approve, p_reason: reason });
  if (error) return failure(previous, form, databaseMessage(error));
  redirect(`/admin/campaigns?done=${approve ? "approved" : "rejected"}`);
}

export async function staffSetPaused(id: string, pause: boolean, previous: FormState, form: FormData): Promise<FormState> {
  const { supabase } = await requireStaff("campaigns.review");
  const reason = String(form.get("pause_reason") ?? "").trim();
  if (!reason) return failure(previous, form, undefined, { pause_reason: "Give a reason for the record." });
  const { error } = await supabase.rpc("set_campaign_paused", { p_campaign_id: id, p_pause: pause, p_reason: reason });
  if (error) return failure(previous, form, databaseMessage(error));
  redirect(`/admin/campaigns/${id}`);
}
