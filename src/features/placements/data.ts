import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { Database } from "@/lib/database.types";
import { requirePublisher, type requireSession } from "@/lib/session";
import type { Opportunity } from "./types";

type Supabase = Awaited<ReturnType<typeof requireSession>>["supabase"];
type Row = Database["public"]["CompositeTypes"]["publisher_opportunity"];

export const PAGE = 6;

/** Campaigns open once a profile has been sent for review. */
export async function requireOnboarded() {
  const session = await requirePublisher();
  if (!session.publisher.onboarding_completed) redirect("/publisher");
  return session;
}

/** Private files open through links that last an hour. */
export async function signedUrls(supabase: Supabase, bucket: "creatives" | "evidence", paths: string[]) {
  if (!paths.length) return new Map<string, string>();
  const { data, error } = await supabase.storage.from(bucket).createSignedUrls([...new Set(paths)], 3600);
  if (error) console.error("Could not open files", error.message);
  return new Map((data ?? []).filter((f) => f.path && f.signedUrl).map((f) => [f.path!, f.signedUrl]));
}

export async function withPreviews(supabase: Supabase, rows: Row[]): Promise<Opportunity[]> {
  const urls = await signedUrls(supabase, "creatives", rows.map((r) => r.storage_path!));
  return rows.map((r) => ({
    id: r.opportunity_id!, name: r.name!, business: r.business_name!, description: r.description, reward: r.reward!,
    video: r.asset_type === "video", previewUrl: urls.get(r.storage_path!) ?? null, caption: r.caption!,
    callToAction: r.call_to_action, instructions: r.instructions, destination: r.destination_url!, ends: r.end_date!,
    placesLeft: r.places_left!, available: r.available!, reasons: r.reasons ?? [], saved: Boolean(r.saved_at),
    declined: r.response === "declined", placementId: r.placement_id,
    city: r.city, verified: Boolean(r.verified), great: Boolean(r.great_match), audience: r.audience ?? [],
  }));
}

export type Filter = { search?: string; category?: string };

export async function loadFeed(supabase: Supabase, offset: number, { search, category }: Filter = {}) {
  const { data, error } = await supabase.rpc("publisher_feed", { p_limit: PAGE, p_offset: offset, p_search: search, p_category: category });
  if (error) throw new Error("Could not load campaigns", { cause: error });
  return withPreviews(supabase, data);
}

/** The app's public address. In production Vercel supplies it, so a new domain is picked up on the next deployment. */
export async function siteUrl() {
  if (process.env.VERCEL_ENV === "production" && process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  return `${h.get("x-forwarded-proto") ?? (host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https")}://${host}`;
}
