"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { databaseMessage, failure, fieldErrors, type FormState } from "@/lib/form";
import { AGE_RANGES, COMMUNITIES, INTERESTS, LANGUAGES, PLATFORMS, STATES, type Platform } from "@/lib/options";
import { normalisePhone } from "@/lib/phone";
import { requirePublisher, requireSession } from "@/lib/session";

const text = (max: number) => z.string().trim().max(max, `Use ${max} characters or fewer.`);
const required = (max: number, message: string) => text(max).min(1, message);
const phone = z.string().transform((value, ctx) => {
  const result = normalisePhone(value);
  if (!result) ctx.addIssue({ code: "custom", message: "Enter a phone number, like 0803 123 4567." });
  return result ?? "";
});
const picks = (options: string[], message?: string) => {
  const list = z.array(z.enum(options as [string, ...string[]]));
  return message ? list.min(1, message) : list;
};
/** People type 1,200 or 1 200. */
const count = (message: string) =>
  z.string().transform((v) => v.replace(/[,\s]/g, "")).pipe(z.string().regex(/^\d{1,7}$/, message)).transform(Number);

export async function startPublisher(previous: FormState, form: FormData): Promise<FormState> {
  const { supabase } = await requireSession();
  if (form.get("consent") !== "on") {
    return failure(previous, form, undefined, { consent: "Accept the terms to continue." });
  }
  const { error } = await supabase.rpc("start_publisher", {
    p_terms_version: String(form.get("terms_version")),
    p_privacy_version: String(form.get("privacy_version")),
  });
  if (error) return failure(previous, form, databaseMessage(error));
  // The header lists what this account can do, so it has to be drawn again.
  revalidatePath("/", "layout");
  redirect("/publisher");
}

const detailsSchema = z.object({
  full_name: required(120, "Enter your full name."),
  phone,
  date_of_birth: z.iso.date("Enter your date of birth."),
  gender: text(40),
  state: z.enum(STATES as [string, ...string[]], "Choose your state."),
  city: required(80, "Enter your city or town."),
  area: text(80),
  occupation: required(80, "Enter what you do."),
  employment_status: text(40),
  industry: text(80),
  institution: text(120),
  interests: picks(INTERESTS, "Choose at least one interest."),
  languages: picks(LANGUAGES),
});

export async function saveDetails(previous: FormState, form: FormData): Promise<FormState> {
  const { supabase } = await requirePublisher();
  const parsed = detailsSchema.safeParse({
    ...Object.fromEntries(form), interests: form.getAll("interests"), languages: form.getAll("languages"),
  });
  if (!parsed.success) return failure(previous, form, undefined, fieldErrors(parsed.error));
  const d = parsed.data;
  const { error } = await supabase.rpc("save_publisher_details", {
    p_full_name: d.full_name, p_phone: d.phone, p_date_of_birth: d.date_of_birth, p_gender: d.gender,
    p_state: d.state, p_city: d.city, p_area: d.area, p_occupation: d.occupation,
    p_employment_status: d.employment_status, p_industry: d.industry, p_institution: d.institution,
    p_interests: d.interests, p_languages: d.languages,
  });
  if (error) return failure(previous, form, databaseMessage(error));
  redirect("/publisher?saved=details");
}

const audienceSchema = z.object({
  estimated_size: count("Enter a number, like 250."),
  typical_views: z.union([z.literal("").transform(() => null), count("Enter a number, like 120.")]),
  locations: picks(STATES, "Choose at least one place."),
  age_ranges: picks(AGE_RANGES, "Choose at least one age group."),
  interests: picks(INTERESTS),
  communities: picks(COMMUNITIES),
});

export async function saveAudience(previous: FormState, form: FormData): Promise<FormState> {
  const { supabase } = await requirePublisher();
  const parsed = audienceSchema.safeParse({
    estimated_size: form.get("estimated_size"), typical_views: form.get("typical_views"),
    locations: form.getAll("locations"), age_ranges: form.getAll("age_ranges"),
    interests: form.getAll("interests"), communities: form.getAll("communities"),
  });
  if (!parsed.success) return failure(previous, form, undefined, fieldErrors(parsed.error));
  const d = parsed.data;
  const segment = (type: string, values: string[]) => values.map((value) => ({ type, value }));
  const { error } = await supabase.rpc("save_audience", {
    p_estimated_size: d.estimated_size,
    // The function takes null here; the generated types do not show nullable arguments.
    p_typical_status_views: d.typical_views as number,
    p_segments: [
      ...segment("location", d.locations), ...segment("age_range", d.age_ranges),
      ...segment("interest", d.interests), ...segment("community", d.communities),
    ],
  });
  if (error) return failure(previous, form, databaseMessage(error));
  redirect("/publisher?saved=audience");
}

export async function saveSocial(previous: FormState, form: FormData): Promise<FormState> {
  const { supabase } = await requirePublisher();
  const platform = String(form.get("platform")) as Platform;
  if (!(platform in PLATFORMS)) return failure(previous, form, undefined, { platform: "Choose a platform." });
  let username = String(form.get("username") ?? "").trim().replace(/^@/, "");
  if (platform === "whatsapp") {
    const number = normalisePhone(username);
    if (!number) return failure(previous, form, undefined, { username: "Enter your WhatsApp number, like 0803 123 4567." });
    username = number;
  } else if (!/^[\w.-]{2,60}$/.test(username)) {
    return failure(previous, form, undefined, { username: "Enter your username only, without a link or spaces." });
  }
  const { error } = await supabase.rpc("save_social_account", { p_platform: platform, p_username: username });
  if (error) return failure(previous, form, databaseMessage(error));
  redirect("/publisher/social?saved=1");
}

export async function removeSocial(platform: string, previous: FormState, form: FormData): Promise<FormState> {
  const { supabase } = await requirePublisher();
  const { error } = await supabase.rpc("remove_social_account", { p_platform: platform });
  if (error) return failure(previous, form, databaseMessage(error));
  redirect("/publisher/social");
}

export async function submitForReview(previous: FormState, form: FormData): Promise<FormState> {
  const { supabase } = await requirePublisher();
  const { error } = await supabase.rpc("submit_publisher_for_verification");
  if (error) return failure(previous, form, databaseMessage(error));
  redirect("/publisher");
}

/** A one-time address the phone uploads its photo to. */
export async function createPhotoUpload(): Promise<{ path: string; url: string } | { error: string }> {
  const { supabase, profile } = await requirePublisher();
  const path = `${profile.id}/${randomUUID()}.jpg`;
  const { data, error } = await supabase.storage.from("photos").createSignedUploadUrl(path);
  if (error) {
    console.error("Could not start a photo upload", error.message);
    return { error: "The upload could not start. Try again." };
  }
  return { path, url: data.signedUrl };
}

/** Uses an uploaded photo, or none, and deletes the person's other photos. */
export async function savePhoto(path: string | null): Promise<{ error?: string }> {
  const { supabase, profile } = await requirePublisher();
  const { error } = await supabase.rpc("set_profile_photo", { p_path: path as string });
  if (error) return { error: databaseMessage(error) };
  const photos = supabase.storage.from("photos");
  const { data } = await photos.list(profile.id);
  const old = (data ?? []).map((f) => `${profile.id}/${f.name}`).filter((name) => name !== path);
  if (old.length) {
    const removed = await photos.remove(old);
    if (removed.error) console.error("Could not delete an old photo", removed.error.message);
  }
  revalidatePath("/", "layout"); // The header shows it on every page.
  return {};
}
