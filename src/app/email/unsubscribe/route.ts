import { NextResponse, type NextRequest } from "next/server";
import { stopEmails } from "@/features/email/stop";

/** Gmail's own "Unsubscribe" button sends a POST here. */
export async function POST(request: NextRequest) {
  const query = request.nextUrl.searchParams;
  const stopped = await stopEmails(query.get("person") ?? "", query.get("kind") ?? "");
  return new NextResponse(null, { status: stopped ? 200 : 400 });
}

/** Mail scanners open every link, so opening it only asks. */
export function GET(request: NextRequest) {
  return NextResponse.redirect(new URL(`/email/stop${request.nextUrl.search}`, request.url));
}
