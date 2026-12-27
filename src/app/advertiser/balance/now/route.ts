import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

/** The balance in the header. The database refuses anyone who is not a member of the business. */
export async function GET(request: NextRequest) {
  const business = request.nextUrl.searchParams.get("business") ?? "";
  const headers = { "Cache-Control": "private, no-store" };
  if (!/^[0-9a-f-]{36}$/i.test(business)) return NextResponse.json({}, { status: 400, headers });
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("advertiser_balance", { p_advertiser_id: business }).single();
  if (error) return NextResponse.json({}, { status: 403, headers });
  return NextResponse.json({ available: data.available }, { headers });
}
