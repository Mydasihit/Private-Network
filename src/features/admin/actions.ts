"use server";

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
  redirect(`/admin?done=${approve ? "approved" : "rejected"}`);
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
