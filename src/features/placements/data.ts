import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { Database } from "@/lib/database.types";
import { requirePublisher, type requireSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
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

/**
 * Loads a page's data while the sign-in check runs, so the two share one trip to the database, as staffPage does.
 * The database makes its own check of who is asking, and the data is only handed over once this one has passed.
 */
export async function onboardedPage<T>(load: (supabase: Supabase) => PromiseLike<T>) {
  const data = Promise.resolve(load(await createClient()));
  data.catch(() => {}); // Awaited below, unless the check sends the person away first.
  const session = await requireOnboarded();
  return [session, await data] as const;
}

/** Private files open through links that last an hour. */
export async function signedUrls(supabase: Supabase, bucket: "creatives" | "evidence", paths: string[]) {
  if (!paths.length) return new Map<string, string>();
  const { data, error } = await supabase.storage.from(bucket).createSignedUrls([...new Set(paths)], 3600);
  if (error) console.error("Could not open files", error.message);
  return new Map((data ?? []).filter((f) => f.path && f.signedUrl).map((f) => [f.path!, f.signedUrl]));
}

export async function withPreviews(supabase: Supabase, rows: Row[]): Promise<Opportunity[]> {
  const files = (r: Row) => r.files as { id: string; type: string; path: string }[];
  const accepted = rows.flatMap((r) => r.placement_id ?? []);
  const [urls, posts] = await Promise.all([
    signedUrls(supabase, "creatives", rows.flatMap((r) => files(r).map((f) => f.path))),
    accepted.length ? supabase.from("placements").select("id, placement_status, can_resubmit, agreed_reward, agreed_click_reward, click_limit").in("id", accepted) : null,
  ]);
  if (posts?.error) throw new Error("Could not load your posts", { cause: posts.error });
  const post = new Map(posts?.data.map((p) => [p.id, p]));
  return rows.map((r) => ({
    post: post.get(r.placement_id ?? "") ?? null,
    id: r.opportunity_id!, name: r.name!, business: r.business_name!, description: r.description, reward: r.reward!, carousel: Boolean(r.carousel),
    clicks: r.click_pay === null ? null : { pay: r.click_pay, limit: r.click_limit!, left: r.clicks_left! },
    files: files(r).map((f) => ({ id: f.id, video: f.type === "video", url: urls.get(f.path) ?? null })), caption: r.caption!,
    callToAction: r.call_to_action, instructions: r.instructions, destination: r.destination_url!, ends: r.end_date!,
    placesLeft: r.places_left!, available: r.available!, reasons: r.reasons ?? [], saved: Boolean(r.saved_at),
    declined: r.response === "declined", placementId: r.placement_id,
    city: r.city, verified: Boolean(r.verified), great: Boolean(r.great_match), audience: r.audience ?? [],
    match: r.match_percent, block: r.block as Opportunity["block"], missing: r.missing ?? [], needs: r.needs ?? [],
  }));
}

export type Filter = { search?: string; category?: string };

export async function loadFeed(supabase: Supabase, offset: number, { search, category }: Filter = {}) {
  const { data, error } = await supabase.rpc("publisher_feed", { p_limit: PAGE, p_offset: offset, p_search: search, p_category: category });
  if (error) throw new Error("Could not load campaigns", { cause: error });
  return withPreviews(supabase, data);
}

/** The app's public address. In production the host supplies it (next.config.ts), so a new domain is picked up on the next deployment. */
export async function siteUrl() {
  if (process.env.SITE_URL) return process.env.SITE_URL;
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  return `${h.get("x-forwarded-proto") ?? (host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https")}://${host}`;
}
