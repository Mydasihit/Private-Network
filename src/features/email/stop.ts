import "server-only";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/lib/database.types";
import { env } from "@/lib/env";

export const stopLink = z.object({ person: z.uuid(), kind: z.enum(["opportunities", "updates"]) });

/** Works without signing in. The database changes nothing for a token it does not know, and does not say so. */
export async function stopEmails(person: string, kind: string) {
  const link = stopLink.safeParse({ person, kind });
  if (!link.success) return false;
  const supabase = createClient<Database>(env.supabaseUrl, env.supabaseKey, { auth: { persistSession: false } });
  const { error } = await supabase.rpc("stop_emails", { p_token: link.data.person, p_kind: link.data.kind });
  if (error) console.error("Could not stop emails", error.code);
  return !error;
}
