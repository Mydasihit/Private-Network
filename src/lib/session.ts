import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

export type Permission =
  | "publishers.read" | "publishers.verify" | "advertisers.read" | "advertisers.verify"
  | "accounts.suspend" | "roles.manage" | "settings.read" | "audit.read" | "finance.read" | "campaigns.read" | "campaigns.review"
  | "matching.manage" | "placements.read" | "placements.review" | "withdrawals.manage" | "disputes.manage"
  | "settings.manage" | "files.delete";

/** The signed-in person and what they have set up, or null when signed out. */
export const getSession = cache(async () => {
  const supabase = await createClient();
  // Checks the token's signature here instead of asking the auth server, which is an ocean away from the app.
  // The database accepts the same token for the same time, so this trusts nothing it does not.
  const { data } = await supabase.auth.getClaims();
  if (!data) return null;
  const { sub: userId, email } = data.claims;

  const [profile, publisher, membership, permissions, unread] = await Promise.all([
    supabase.from("profiles").select("id, full_name, phone, account_status, avatar_path, email_opportunities, email_updates").eq("id", userId).maybeSingle(),
    supabase.from("publishers").select("*").eq("user_id", userId).maybeSingle(),
    supabase
      .from("organization_members")
      .select("membership_role, organizations(*, advertisers(*))")
      .eq("user_id", userId)
      .eq("membership_status", "active")
      .limit(1)
      .maybeSingle(),
    supabase.rpc("my_permissions"),
    supabase.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", userId).is("read_at", null),
  ]);
  const failed = profile.error ?? publisher.error ?? membership.error ?? permissions.error;
  if (failed) throw new Error("Could not load the account", { cause: failed });

  if (!profile.data) return null; // The account was deleted after the token was issued.

  const organization = membership.data?.organizations ?? null;
  return {
    supabase,
    email: email ?? "",
    profile: profile.data,
    publisher: publisher.data,
    organization,
    advertiser: organization?.advertisers ?? null,
    permissions: (permissions.data ?? []) as Permission[],
    unread: unread.count ?? 0,
  };
});

export async function requireSession() {
  const session = await getSession();
  if (!session) redirect("/sign-in");
  if (session.profile.account_status !== "active") redirect("/suspended");
  return session;
}

export async function requirePublisher() {
  const session = await requireSession();
  if (!session.publisher) redirect("/start");
  return { ...session, publisher: session.publisher };
}

export async function requireAdvertiser() {
  const session = await requireSession();
  if (!session.advertiser || !session.organization) redirect("/start");
  return { ...session, advertiser: session.advertiser, organization: session.organization };
}

const STAFF: Permission[] = ["publishers.verify", "advertisers.verify", "roles.manage", "finance.read", "campaigns.review", "placements.review"];

export async function requireStaff(permission?: Permission) {
  const session = await requireSession();
  const allowed = permission
    ? session.permissions.includes(permission)
    : STAFF.some((p) => session.permissions.includes(p));
  if (!allowed) redirect("/");
  return session;
}

/**
 * Loads a staff page's data while the permission check runs, so the two share one trip to the database.
 * The data is only handed over once the check has passed, and row level security applies to it either way.
 */
export async function staffPage<T>(permission: Permission | undefined, load: (supabase: Awaited<ReturnType<typeof createClient>>) => PromiseLike<T>) {
  const data = Promise.resolve(load(await createClient()));
  data.catch(() => {}); // Awaited below, unless the check sends the person away first.
  const session = await requireStaff(permission);
  return [session, await data] as const;
}

type Session = NonNullable<Awaited<ReturnType<typeof getSession>>>;

export const isStaff = (session: Session) => STAFF.some((p) => session.permissions.includes(p));

/** Where someone lands after signing in. */
export function homeFor(session: Session) {
  if (session.publisher) return session.publisher.onboarding_completed ? "/publisher/feed" : "/publisher";
  if (session.advertiser) return "/advertiser";
  return isStaff(session) ? "/admin" : "/start";
}

/** Goes there directly, so signing in never waits for the public home page and its 3D scene. */
export async function goHome(): Promise<never> {
  const session = await getSession();
  redirect(session ? homeFor(session) : "/");
}
