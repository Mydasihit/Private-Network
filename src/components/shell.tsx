import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { signOut } from "@/features/auth/actions";
import { getSession, isStaff } from "@/lib/session";
import { Loading } from "./ui";

export function Brand() {
  return (
    <Link href="/" className="inline-flex min-h-11 items-center gap-2 font-display text-lg font-bold">
      <svg viewBox="0 0 24 24" className="size-6" aria-hidden>
        <circle cx="12" cy="12" r="9.5" fill="none" stroke="var(--color-marigold)" strokeWidth="3" strokeDasharray="16.9 3" />
      </svg>
      Private Network
    </Link>
  );
}

/** For pages anyone can open: sign-in, sign-up and legal text. */
export function PublicShell({ children }: { children: ReactNode }) {
  return (
    <>
      <header className="bg-indigo-deep text-white"><div className="mx-auto max-w-xl px-4 py-2"><Brand /></div></header>
      <main className="mx-auto max-w-xl px-4 py-8"><Suspense fallback={<Loading />}>{children}</Suspense></main>
    </>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <>
      <header className="bg-indigo-deep text-white">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-x-4 px-4 py-2">
          <Brand />
          <Suspense fallback={<div className="min-h-11" />}><AppNav /></Suspense>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-8"><Suspense fallback={<Loading />}>{children}</Suspense></main>
    </>
  );
}

async function AppNav() {
  const session = await getSession();
  if (!session) return null;
  const areas = [
    session.publisher && [session.publisher.onboarding_completed ? "/publisher/feed" : "/publisher", "Publisher"],
    session.advertiser && ["/advertiser", "Business"],
    isStaff(session) && ["/admin", "Admin"],
  ].filter((a): a is string[] => Boolean(a));
  return (
    <nav aria-label="Main" className="flex flex-wrap items-center gap-x-4 text-sm font-semibold">
      {areas.map(([href, label]) => (
        <Link key={href} href={href} className="inline-flex min-h-11 items-center underline-offset-4 hover:underline">{label}</Link>
      ))}
      <Link href="/notifications" className="inline-flex min-h-11 items-center gap-1.5 underline-offset-4 hover:underline">
        News{session.unread > 0 && <span className="rounded-full bg-marigold px-2 text-ink"><span className="sr-only">, unread: </span>{session.unread > 99 ? "99+" : session.unread}</span>}
      </Link>
      <form action={signOut}><button className="min-h-11 underline-offset-4 hover:underline">Sign out</button></form>
    </nav>
  );
}
