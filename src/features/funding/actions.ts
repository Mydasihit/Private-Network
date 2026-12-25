"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { databaseMessage, failure, type FormState } from "@/lib/form";
import { requireAdvertiser } from "@/lib/session";

export async function startFunding(previous: FormState, form: FormData): Promise<FormState> {
  const { supabase, advertiser } = await requireAdvertiser();
  const amount = String(form.get("amount") ?? "").replace(/[₦,\s]/g, "");
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(amount)) {
    return failure(previous, form, undefined, { amount: "Enter an amount in naira, like 25,000." });
  }
  const { data, error } = await supabase.rpc("start_funding", {
    p_advertiser_id: advertiser.id, p_amount: Number(amount), p_key: String(form.get("key")),
  });
  if (error) return failure(previous, form, databaseMessage(error));
  // Gives the form a new key, so the next payment is a new request.
  revalidatePath("/advertiser/wallet");
  redirect(`/advertiser/wallet/pay/${data}`);
}

export async function finishSandboxPayment(id: string, succeed: boolean, previous: FormState, form: FormData): Promise<FormState> {
  const { supabase } = await requireAdvertiser();
  const { error } = await supabase.rpc("finish_sandbox_payment", { p_funding_id: id, p_succeed: succeed });
  if (error) return failure(previous, form, databaseMessage(error));
  revalidatePath("/advertiser", "layout");
  redirect("/advertiser/wallet");
}
