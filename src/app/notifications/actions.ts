"use server";

import { revalidatePath } from "next/cache";
import { databaseMessage, failure, type FormState } from "@/lib/form";
import { requireSession } from "@/lib/session";

export async function markRead(previous: FormState, form: FormData): Promise<FormState> {
  const { supabase } = await requireSession();
  const { error } = await supabase.rpc("mark_notifications_read");
  if (error) return failure(previous, form, databaseMessage(error));
  revalidatePath("/", "layout");
  return { attempt: previous.attempt + 1 };
}
