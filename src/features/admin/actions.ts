"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { databaseMessage, failure, type FormState } from "@/lib/form";
import { requireStaff } from "@/lib/session";

// The database checks each permission again; these guards only give a quicker answer.

export async function decide(caseId: string, approve: boolean, previous: FormState, form: FormData): Promise<FormState> {
  const { supabase } = await requireStaff();
  const reason = String(form.get("reason") ?? "").trim();
  if (!approve && !reason) return failure(previous, form, undefined, { reason: "Give a reason so they know what to fix." });
  const { error } = await supabase.rpc("decide_verification", { p_case_id: caseId, p_approve: approve, p_reason: reason });
  if (error) return failure(previous, form, databaseMessage(error));
  redirect(`/admin/reviews?done=${approve ? "approved" : "rejected"}`);
}

export async function setSuspended(
  target: { caseId: string; kind: "user" | "organization"; id: string; suspend: boolean },
  previous: FormState, form: FormData,
): Promise<FormState> {
  const { supabase } = await requireStaff("accounts.suspend");
  const reason = String(form.get("status_reason") ?? "").trim();
  if (!reason) return failure(previous, form, undefined, { status_reason: "Give a reason for the record." });
  const { error } = target.kind === "user"
    ? await supabase.rpc("set_account_status", { p_user_id: target.id, p_suspend: target.suspend, p_reason: reason })
    : await supabase.rpc("set_organization_status", { p_organization_id: target.id, p_suspend: target.suspend, p_reason: reason });
  if (error) return failure(previous, form, databaseMessage(error));
  redirect(`/admin/cases/${target.caseId}`);
}

export async function addStaff(previous: FormState, form: FormData): Promise<FormState> {
  const { supabase } = await requireStaff("roles.manage");
  const { error } = await supabase.rpc("set_staff_role", {
    p_email: String(form.get("email") ?? ""), p_role: String(form.get("role") ?? ""), p_grant: true,
  });
  if (error) return failure(previous, form, databaseMessage(error));
  redirect("/admin/team");
}

export async function removeStaff(target: { email: string; role: string }, previous: FormState, form: FormData): Promise<FormState> {
  const { supabase } = await requireStaff("roles.manage");
  const { error } = await supabase.rpc("set_staff_role", { p_email: target.email, p_role: target.role, p_grant: false });
  if (error) return failure(previous, form, databaseMessage(error));
  redirect("/admin/team");
}

export async function changeSetting(key: string, previous: FormState, form: FormData): Promise<FormState> {
  const { supabase } = await requireStaff("settings.manage");
  const value = String(form.get(key) ?? "").replace(/[₦,%\s]/g, "");
  if (!/^\d{1,10}(\.\d{1,2})?$/.test(value)) return failure(previous, form, undefined, { [key]: "Enter a number." });
  const { error } = await supabase.rpc("change_setting", { p_key: key, p_value: key === "platform_fee_rate" ? Number((Number(value) / 100).toFixed(4)) : Number(value) });
  if (error) return failure(previous, form, databaseMessage(error));
  redirect("/admin/settings?saved=1");
}

/** Deletes as the signed-in person. The database only lets them delete files past their keeping time. */
export async function deleteOldFiles(previous: FormState, form: FormData): Promise<FormState> {
  const { supabase } = await requireStaff("files.delete");
  const { data, error } = await supabase.rpc("expired_files");
  if (error) return failure(previous, form, databaseMessage(error));
  for (const bucket of ["evidence", "creatives"]) {
    const names = data.filter((f) => f.bucket === bucket).map((f) => f.name);
    if (!names.length) continue;
    const removed = await supabase.storage.from(bucket).remove(names);
    if (removed.error) {
      console.error("Could not delete old files", removed.error.message);
      return failure(previous, form, "Some files could not be deleted. Try again.");
    }
  }
  const noted = await supabase.rpc("note_deleted_files");
  if (noted.error) return failure(previous, form, databaseMessage(noted.error));
  revalidatePath("/admin/files");
  return { attempt: previous.attempt + 1 };
}
