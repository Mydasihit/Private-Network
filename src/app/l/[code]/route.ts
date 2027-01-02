import { createClient } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "@/lib/database.types";
import { env } from "@/lib/env";
import { isAutomatic } from "@/lib/visitors";

/**
 * Opens the business's page and counts the visit. The visitor id is random, lasts 30 days and is only
 * sent back to this one link, so it cannot follow anyone between campaigns. No address or device is stored.
 */
export async function GET(request: NextRequest, { params }: RouteContext<"/l/[code]">) {
  const { code } = await params;
  const known = request.cookies.get("visitor")?.value;
  const visitor = known && /^[0-9a-f-]{36}$/.test(known) ? known : crypto.randomUUID();
  const count = !isAutomatic(request.headers);

  const supabase = createClient<Database>(env.supabaseUrl, env.supabaseKey, { auth: { persistSession: false } });
  const { data, error } = await supabase.rpc("visit_link", { p_code: code, p_visitor: visitor, p_count: count });
  if (error) console.error("Could not open a link", error.message);
  if (!data) return NextResponse.redirect(new URL("/link-not-found", request.url));

  const response = NextResponse.redirect(data, 302);
  response.headers.set("cache-control", "no-store");
  response.headers.set("x-robots-tag", "noindex");
  if (count) {
    response.cookies.set("visitor", visitor, {
      path: `/l/${code}`, maxAge: 30 * 86_400, httpOnly: true, sameSite: "lax", secure: request.nextUrl.protocol === "https:",
    });
  }
  return response;
}
