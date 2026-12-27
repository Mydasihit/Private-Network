import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/** A profile photo. Storage hands it only to its owner and to staff. A new photo gets a new address, so browsers may keep it. */
export async function GET(_: Request, { params }: RouteContext<"/photos/[person]/[file]">) {
  const { person, file } = await params;
  const missing = () => new NextResponse(null, { status: 404, headers: { "Cache-Control": "private, no-store" } });
  if (!/^[0-9a-f-]{36}$/.test(person) || !/^[0-9a-f-]{36}\.(jpg|png|webp)$/.test(file)) return missing();
  const supabase = await createClient();
  const { data, error } = await supabase.storage.from("photos").download(`${person}/${file}`);
  if (error) return missing();
  return new NextResponse(data, {
    headers: { "Content-Type": data.type, "Cache-Control": "private, max-age=604800, immutable", "X-Content-Type-Options": "nosniff" },
  });
}
