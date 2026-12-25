"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { databaseMessage, failure, type FormState } from "@/lib/form";
import { formatNaira, parseNaira } from "@/lib/format";
import { BANKS } from "@/lib/options";
import { requireAdvertiser, requirePublisher, requireStaff } from "@/lib/session";

export async function saveBank(previous: FormState, form: FormData): Promise<FormState> {
  const { supabase } = await requirePublisher();
  const bank = String(form.get("bank") ?? "");
  const number = String(form.get("number") ?? "").replace(/\s/g, "");
  const name = String(form.get("account_name") ?? "").trim();
  const errors: Record<string, string> = {};
  if (!BANKS.includes(bank)) errors.bank = "Choose your bank.";
  if (!/^\d{10}$/.test(number)) errors.number = "Enter the 10-digit account number.";
  if (!name) errors.account_name = "Enter the name on the account.";
  if (Object.keys(errors).length) return failure(previous, form, undefined, errors);
  const { error } = await supabase.rpc("save_payout_account", { p_bank: bank, p_number: number, p_account_name: name });
  if (error) return failure(previous, form, databaseMessage(error));
  redirect("/publisher/earnings?done=bank");
}

export async function requestWithdrawal(previous: FormState, form: FormData): Promise<FormState> {
  const { supabase } = await requirePublisher();
  const amount = parseNaira(form.get("amount"));
  if (amount === null) return failure(previous, form, undefined, { amount: "Enter an amount in naira, like 2,500." });
  const { error } = await supabase.rpc("request_withdrawal", { p_amount: amount, p_key: String(form.get("key")) });
  if (error) return failure(previous, form, databaseMessage(error));
  revalidatePath("/publisher/earnings");
  redirect("/publisher/earnings?done=withdrawal");
}

export async function cancelWithdrawal(id: string, previous: FormState, form: FormData): Promise<FormState> {
  const { supabase } = await requirePublisher();
  const { error } = await supabase.rpc("cancel_withdrawal", { p_withdrawal_id: id });
  if (error) return failure(previous, form, databaseMessage(error));
  revalidatePath("/publisher/earnings");
  return { attempt: previous.attempt + 1 };
}

export async function decideWithdrawal(id: string, approve: boolean, previous: FormState, form: FormData): Promise<FormState> {
  const { supabase } = await requireStaff("withdrawals.manage");
  const reason = String(form.get("reason") ?? "").trim();
  if (!approve && !reason) return failure(previous, form, undefined, { reason: "Give a reason so they know what went wrong." });
  const { error } = await supabase.rpc("decide_withdrawal", { p_withdrawal_id: id, p_approve: approve, p_reason: reason });
  if (error) return failure(previous, form, databaseMessage(error));
  if (approve) {
    revalidatePath(`/admin/withdrawals/${id}`);
    return { attempt: previous.attempt + 1 };
  }
  redirect("/admin/withdrawals");
}

export async function recordPayout(id: string, previous: FormState, form: FormData): Promise<FormState> {
  const { supabase } = await requireStaff("withdrawals.manage");
  const reference = String(form.get("reference") ?? "").trim();
  const typed = String(form.get("fee") ?? "").trim();
  const fee = typed ? parseNaira(typed) : 0;
  const errors: Record<string, string> = {};
  if (!reference) errors.reference = "Enter the reference from your bank.";
  if (fee === null) errors.fee = "Enter the charge in naira, or leave it empty.";
  if (Object.keys(errors).length) return failure(previous, form, undefined, errors);
  const { error } = await supabase.rpc("record_payout", { p_withdrawal_id: id, p_reference: reference, p_fee: fee! });
  if (error) return failure(previous, form, databaseMessage(error));
  redirect("/admin/withdrawals?done=paid");
}

export async function failPayout(id: string, previous: FormState, form: FormData): Promise<FormState> {
  const { supabase } = await requireStaff("withdrawals.manage");
  const reason = String(form.get("reason") ?? "").trim();
  if (!reason) return failure(previous, form, undefined, { reason: "Give a reason so they know what went wrong." });
  const { error } = await supabase.rpc("fail_payout", { p_withdrawal_id: id, p_reason: reason });
  if (error) return failure(previous, form, databaseMessage(error));
  redirect("/admin/withdrawals?done=returned");
}

export async function recordRefund(previous: FormState, form: FormData): Promise<FormState> {
  const { supabase } = await requireStaff("withdrawals.manage");
  const amount = parseNaira(form.get("amount"));
  const errors: Record<string, string> = {};
  if (!form.get("advertiser")) errors.advertiser = "Choose a business.";
  if (!amount) errors.amount = "Enter the amount you sent.";
  if (!String(form.get("reference") ?? "").trim()) errors.reference = "Enter the bank reference.";
  if (Object.keys(errors).length) return failure(previous, form, undefined, errors);
  const { error } = await supabase.rpc("record_refund", {
    p_advertiser_id: String(form.get("advertiser")), p_amount: amount!, p_reference: String(form.get("reference")), p_key: String(form.get("key")),
  });
  if (error) return failure(previous, form, databaseMessage(error));
  redirect(`/admin/money?refunded=${encodeURIComponent(formatNaira(amount!))}`);
}

export async function recordReconciliation(previous: FormState, form: FormData): Promise<FormState> {
  const { supabase } = await requireStaff("withdrawals.manage");
  const amount = parseNaira(form.get("statement"));
  if (amount === null) return failure(previous, form, undefined, { statement: "Enter the balance on the statement." });
  const { error } = await supabase.rpc("record_reconciliation", { p_statement_balance: amount, p_note: String(form.get("note") ?? "") });
  if (error) return failure(previous, form, databaseMessage(error));
  revalidatePath("/admin/money");
  return { attempt: previous.attempt + 1 };
}

export async function openDispute(placement: string, as: "publisher" | "advertiser", path: string, previous: FormState, form: FormData): Promise<FormState> {
  const { supabase } = as === "publisher" ? await requirePublisher() : await requireAdvertiser();
  const text = String(form.get("description") ?? "").trim();
  if (!text) return failure(previous, form, undefined, { description: "Tell us what is wrong." });
  const { error } = await supabase.rpc("open_dispute", { p_placement_id: placement, p_description: text });
  if (error) return failure(previous, form, databaseMessage(error));
  revalidatePath(path);
  return { attempt: previous.attempt + 1 };
}

export async function resolveDispute(id: string, agree: boolean, previous: FormState, form: FormData): Promise<FormState> {
  const { supabase } = await requireStaff("disputes.manage");
  const field = agree ? "agree_note" : "disagree_note";
  const text = String(form.get(field) ?? "").trim();
  if (!text) return failure(previous, form, undefined, { [field]: "Explain the decision. They will see it." });
  const { error } = await supabase.rpc("resolve_dispute", { p_dispute_id: id, p_agree: agree, p_resolution: text });
  if (error) return failure(previous, form, databaseMessage(error));
  redirect("/admin/disputes");
}

export async function reversePlacement(id: string, previous: FormState, form: FormData): Promise<FormState> {
  const { supabase } = await requireStaff("disputes.manage");
  const reason = String(form.get("reverse_reason") ?? "").trim();
  if (!reason) return failure(previous, form, undefined, { reverse_reason: "Give a reason so they know what went wrong." });
  const { error } = await supabase.rpc("reverse_placement", { p_placement_id: id, p_reason: reason });
  if (error) return failure(previous, form, databaseMessage(error));
  revalidatePath(`/admin/placements/${id}`);
  return { attempt: previous.attempt + 1 };
}
