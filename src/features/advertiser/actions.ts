"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { databaseMessage, failure, fieldErrors, type FormState } from "@/lib/form";
import { INDUSTRIES, STATES } from "@/lib/options";
import { requireSession } from "@/lib/session";

const schema = z.object({
  business_name: z.string().trim().min(2, "Enter your business name.").max(120, "That name is too long."),
  industry: z.enum(INDUSTRIES as [string, ...string[]], "Choose an industry."),
  state: z.enum(STATES as [string, ...string[]], "Choose a state."),
  city: z.string().trim().min(1, "Enter a city or town.").max(80, "Use 80 characters or fewer."),
  // Most people leave out https://, so add it for them.
  website: z.string().trim().transform((v) => (v && !/^https?:\/\//i.test(v) ? `https://${v}` : v))
    .refine((v) => !v || z.url({ protocol: /^https?$/, hostname: z.regexes.domain }).safeParse(v).success, "Enter a website, like example.com."),
  registration_number: z.string().trim().max(40, "Use 40 characters or fewer."),
});

export async function saveBusiness(previous: FormState, form: FormData): Promise<FormState> {
  const { supabase, advertiser } = await requireSession();
  const parsed = schema.safeParse(Object.fromEntries(form));
  const errors = parsed.success ? {} : fieldErrors(parsed.error);
  if (!advertiser && form.get("consent") !== "on") errors.consent = "Accept the terms to continue.";
  if (!parsed.success || Object.keys(errors).length) return failure(previous, form, undefined, errors);

  const d = parsed.data;
  const business = {
    p_business_name: d.business_name, p_industry: d.industry, p_state: d.state, p_city: d.city,
    p_website: d.website, p_registration_number: d.registration_number,
  };
  const { error } = advertiser
    ? await supabase.rpc("update_advertiser", { p_advertiser_id: advertiser.id, ...business })
    : await supabase.rpc("create_advertiser", {
        ...business,
        p_terms_version: String(form.get("terms_version")),
        p_privacy_version: String(form.get("privacy_version")),
      });
  if (error) return failure(previous, form, databaseMessage(error));
  // The header lists what this account can do, so it has to be drawn again.
  revalidatePath("/", "layout");
  redirect("/advertiser");
}
