import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { cache } from "react";
import type { Database } from "@/lib/database.types";
import { env } from "@/lib/env";

/** Acts as the signed-in person, so row level security applies to every query. One per page load. */
export const createClient = cache(async () => {
  // Session checks compare against the clock, so they must run per request and never while prerendering.
  await connection();
  const store = await cookies();
  return createServerClient<Database>(env.supabaseUrl, env.supabaseKey, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (all) => {
        try {
          for (const { name, value, options } of all) store.set(name, value, options);
        } catch {
          // Pages cannot set cookies. The proxy has already refreshed the session.
        }
      },
    },
  });
});
