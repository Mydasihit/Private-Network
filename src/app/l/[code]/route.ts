import { createHmac } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "@/lib/database.types";
import { env } from "@/lib/env";
import { createClient as signedInClient } from "@/lib/supabase/server";
import { isAutomatic } from "@/lib/visitors";

/**
 * Opens the business's page and counts the visit. The visitor id is random, lasts 30 days and is only
 * sent back to this one link, so it cannot follow anyone between campaigns.
 *
 * Some visits earn the publisher money, so the database also gets proof that the visit came through here (the key)
 * and a fingerprint of the internet connection. The fingerprint differs for every link, cannot be turned back into
 * an address without the key, and is erased once the clicks are settled. The address itself is never stored.
 */
export async function GET(request: NextRequest, { params }: RouteContext<"/l/[code]">) {
  const { code } = await params;
  const known = request.cookies.get("visitor")?.value;
  const visitor = known && /^[0-9a-f-]{36}$/.test(known) ? known : crypto.randomUUID();
  const count = !isAutomatic(request.headers);

  const key = process.env.CLICK_KEY;
  // Set by Netlify itself, so a visitor cannot choose it. Without it, everyone looks like one connection and few clicks pay.
  const address = request.headers.get("x-nf-client-connection-ip") ?? "unknown";
  const visit = {
    p_code: code, p_visitor: visitor, p_count: count, p_key: key,
    p_network: key && createHmac("sha256", key).update(`${code}:${address}`).digest("hex"),
  };
  // As the signed-in person, when there is one, so nobody earns from their own clicks.
  let { data, error } = await (await signedInClient()).rpc("visit_link", visit);
  if (error) {
    // An old or broken sign-in must not break the link.
    ({ data, error } = await createClient<Database>(env.supabaseUrl, env.supabaseKey, { auth: { persistSession: false } }).rpc("visit_link", visit));
  }
  if (error) console.error("Could not open a link", error.message);
  if (!data) return NextResponse.redirect(new URL("/link-not-found", request.url));

  const response = NextResponse.redirect(data, 302);
  response.headers.set("cache-control", "no-store");
  if (count) {
    response.cookies.set("visitor", visitor, {
      path: `/l/${code}`, maxAge: 30 * 86_400, httpOnly: true, sameSite: "lax", secure: request.nextUrl.protocol === "https:",
    });
  }
  return response;
}
