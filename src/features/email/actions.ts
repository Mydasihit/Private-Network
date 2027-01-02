"use server";

import { redirect } from "next/navigation";
import { databaseMessage, failure, type FormState } from "@/lib/form";
import { requireSession, requireStaff } from "@/lib/session";
import { stopEmails } from "./stop";

export async function saveEmailChoices(previous: FormState, form: FormData): Promise<FormState> {
  const { supabase } = await requireSession();
  const { error } = await supabase.rpc("save_email_choices", { p_opportunities: form.has("opportunities"), p_updates: form.has("updates") });
  if (error) return failure(previous, form, databaseMessage(error));
  redirect("/notifications?saved=1");
}

export async function stopFromLink(person: string, kind: string, previous: FormState, form: FormData): Promise<FormState> {
  if (!(await stopEmails(person, kind))) return failure(previous, form, "That did not work. Try again in a minute.");
  redirect("/email/stop?done=1");
}

export async function sendTestEmail(previous: FormState, form: FormData): Promise<FormState> {
  const { supabase } = await requireStaff("settings.manage");
  const { error } = await supabase.rpc("send_test_email");
  if (error) return failure(previous, form, databaseMessage(error));
  redirect("/admin/settings?tested=1");
}
