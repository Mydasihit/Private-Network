"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { databaseMessage, failure, type FormState } from "@/lib/form";
import { parseNaira } from "@/lib/format";
import { normalisePhone } from "@/lib/phone";
import { requireAdvertiser, requireStaff } from "@/lib/session";

const BALANCE = "/advertiser/balance";

export async function markSent(id: string, previous: FormState, form: FormData): Promise<FormState> {
  const { supabase } = await requireAdvertiser();
  const { error } = await supabase.rpc("mark_funding_sent", { p_funding_id: id });
  if (error) return failure(previous, form, databaseMessage(error));
  revalidatePath(BALANCE);
  redirect(`${BALANCE}?done=sent`);
}

export async function cancelFunding(id: string, previous: FormState, form: FormData): Promise<FormState> {
  const { supabase } = await requireAdvertiser();
  const { error } = await supabase.rpc("cancel_funding", { p_funding_id: id });
  if (error) return failure(previous, form, databaseMessage(error));
  revalidatePath(BALANCE);
  redirect(BALANCE);
}

export async function confirmFunding(id: string, previous: FormState, form: FormData): Promise<FormState> {
  const { supabase } = await requireStaff("withdrawals.manage");
  const received = parseNaira(form.get("received"));
  const reference = String(form.get("reference") ?? "").trim();
  const errors: Record<string, string> = {};
  if (!received) errors.received = "Enter the amount that arrived.";
  if (!reference) errors.reference = "Enter the reference from the bank statement.";
  if (Object.keys(errors).length) return failure(previous, form, undefined, errors);
  const { error } = await supabase.rpc("confirm_funding", {
    p_funding_id: id, p_received: received!, p_bank_reference: reference, p_note: String(form.get("note") ?? ""),
  });
  if (error) return failure(previous, form, databaseMessage(error));
  redirect("/admin/topups?done=confirmed");
}

/** Checks what was typed and shows it back. Nothing is saved yet. */
export async function checkTopUp(previous: FormState, form: FormData): Promise<FormState> {
  await requireStaff("withdrawals.manage");
  const amount = parseNaira(form.get("amount"));
  const business = String(form.get("business") ?? "");
  const reference = String(form.get("reference") ?? "").trim();
  const errors: Record<string, string> = {};
  if (!business) errors.business = "Choose the business.";
  if (!amount) errors.amount = "Enter the amount that arrived.";
  if (reference.replace(/\s/g, "").length < 4) errors.reference = "Enter the reference from the bank statement.";
  if (Object.keys(errors).length) return failure(previous, form, undefined, errors);
  redirect(`/admin/topups/new/check?${new URLSearchParams({ business, amount: String(amount), reference })}`);
}

export async function addTopUp(checked: { business: string; amount: number; reference: string }, previous: FormState, form: FormData): Promise<FormState> {
  const { supabase } = await requireStaff("withdrawals.manage");
  const { data, error } = await supabase.rpc("add_top_up", {
    p_advertiser_id: checked.business, p_amount: checked.amount, p_bank_reference: checked.reference, p_key: String(form.get("key")),
  });
  if (error) return failure(previous, form, databaseMessage(error));
  redirect(`/admin/topups/${data}?done=added`);
}

export async function undoTopUp(id: string, previous: FormState, form: FormData): Promise<FormState> {
  const { supabase } = await requireStaff("withdrawals.manage");
  const reason = String(form.get("reason") ?? "").trim();
  if (!reason) return failure(previous, form, undefined, { reason: "Give a reason so they know what went wrong." });
  const { error } = await supabase.rpc("reverse_top_up", { p_funding_id: id, p_reason: reason });
  if (error) return failure(previous, form, databaseMessage(error));
  redirect(`/admin/topups/${id}?done=undone`);
}

export async function rejectFunding(id: string, previous: FormState, form: FormData): Promise<FormState> {
  const { supabase } = await requireStaff("withdrawals.manage");
  const reason = String(form.get("reason") ?? "").trim();
  if (!reason) return failure(previous, form, undefined, { reason: "Give a reason so they know what went wrong." });
  const { error } = await supabase.rpc("reject_funding", { p_funding_id: id, p_reason: reason });
  if (error) return failure(previous, form, databaseMessage(error));
  redirect("/admin/topups?done=closed");
}

export async function setTopUpWhatsapp(previous: FormState, form: FormData): Promise<FormState> {
  const { supabase } = await requireStaff("settings.manage");
  const number = normalisePhone(String(form.get("whatsapp") ?? ""));
  if (!number) return failure(previous, form, undefined, { whatsapp: "Enter a WhatsApp number, like 0803 123 4567." });
  const { error } = await supabase.rpc("set_top_up_whatsapp", { p_number: number });
  if (error) return failure(previous, form, databaseMessage(error));
  redirect("/admin/settings?saved=1");
}

export async function setReceivingBank(previous: FormState, form: FormData): Promise<FormState> {
  const { supabase } = await requireStaff("settings.manage");
  const [bank, number, name] = ["bank", "number", "account_name"].map((k) => String(form.get(k) ?? "").trim());
  const errors: Record<string, string> = {};
  if (!bank) errors.bank = "Enter the bank.";
  if (!/^\d{10}$/.test(number.replace(/\s/g, ""))) errors.number = "Enter the 10-digit account number.";
  if (!name) errors.account_name = "Enter the name on the account.";
  if (Object.keys(errors).length) return failure(previous, form, undefined, errors);
  const { error } = await supabase.rpc("set_receiving_bank", { p_bank: bank, p_number: number.replace(/\s/g, ""), p_account_name: name });
  if (error) return failure(previous, form, databaseMessage(error));
  redirect("/admin/settings?saved=1");
}
