import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { signOut } from "@/features/auth/actions";
import { getSession, isStaff } from "@/lib/session";
import { Icon } from "./icons";
import { LiveBalance } from "./live-balance";
import { Menu } from "./menu";
import { Avatar, Loading } from "./ui";

export function Brand({ short }: { short?: boolean }) {
  return (
    <Link href="/" className="inline-flex min-h-11 items-center gap-3 text-[1.0625rem] leading-[1.15] font-semibold tracking-tight">
      <svg viewBox="0 0 32 40" className="h-10 w-8" aria-hidden>
        <path fill="var(--color-plum)" fillRule="evenodd" d="M3.5 40A3.5 3.5 0 0 1 0 36.500V16C0 7 7 0 16 0s16 6.800 16 15.500S25 31 16 31h-4v5a4 4 0 0 1-4 4zM11 22v-6.500a5.750 5.750 0 1 1 5.750 6.500z" />
      </svg>
      <span className={short ? "max-sm:sr-only" : undefined}>Private<br />Network</span>
    </Link>
  );
}

/** For pages anyone can open: sign-in, sign-up and legal text. */
export function PublicShell({ children }: { children: ReactNode }) {
  return (
    <>
      <header className="mx-auto max-w-xl px-4 pt-4"><Brand /></header>
      <main className="mx-auto max-w-xl px-4 pt-6 pb-12"><Suspense fallback={<Loading />}>{children}</Suspense></main>
    </>
  );
}

/** With `balance`, the header also shows what the person's business has ready to spend. */
export function AppShell({ balance, children }: { balance?: boolean; children: ReactNode }) {
  return (
    <>
      <header className="mx-auto flex max-w-3xl items-center justify-between gap-2 px-4 pt-4">
        <Brand short={balance} />
        <div className="flex items-center gap-2">
          {balance && <Suspense fallback={null}><Balance /></Suspense>}
          <Suspense fallback={<div className="min-h-11" />}><Account /></Suspense>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 pt-5 pb-10"><Suspense fallback={<Loading />}>{children}</Suspense></main>
    </>
  );
}

const now = () => Date.now();

async function Balance() {
  const session = await getSession();
  if (!session?.advertiser) return null;
  const { data } = await session.supabase.rpc("advertiser_balance", { p_advertiser_id: session.advertiser.id }).maybeSingle();
  return data && <LiveBalance advertiserId={session.advertiser.id} initial={data.available} readAt={now()} />;
}

export async function Account() {
  const session = await getSession();
  if (!session) return null;
  const areas = [
    session.publisher && [session.publisher.onboarding_completed ? "/publisher/feed" : "/publisher", "Publisher"],
    session.advertiser && ["/advertiser", "Business"],
    isStaff(session) && ["/admin", "Admin"],
  ].filter((a): a is string[] => Boolean(a));
  const row = "flex min-h-11 w-full items-center rounded-xl px-3 text-left font-medium hover:bg-wash";
  const { unread } = session;
  return (
    <div className="flex items-center gap-2">
      <Link href="/notifications" aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"} className="relative grid size-11 place-items-center text-plum">
        <Icon name="bell" className="size-7" />
        {unread > 0 && <span className="absolute top-0.5 right-0 grid min-w-5 place-items-center rounded-full bg-[#d81530] px-1 text-xs leading-5 font-semibold text-white" aria-hidden>{unread > 99 ? "99+" : unread}</span>}
      </Link>
      <Menu label="Your account" trigger={<Avatar name={session.profile.full_name ?? session.email} photo={session.profile.avatar_path} className="size-11" />}>
        <nav aria-label="Main" className="absolute top-13 right-0 z-20 w-52 rounded-2xl border border-line bg-white p-2 shadow-xl">
          {areas.map(([href, label]) => <Link key={href} href={href} className={row}>{label}</Link>)}
          <form action={signOut}><button className={row}>Sign out</button></form>
        </nav>
      </Menu>
    </div>
  );
}
