"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

const icon = (d: string): ReactNode => (
  <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>
);
const tabs = [
  { href: "/publisher/feed", label: "Campaigns", also: "/publisher/campaigns", icon: icon("M4 5h16v11H4zM8 20h8") },
  { href: "/publisher/saved", label: "Saved", icon: icon("M6 4h12v16l-6-4-6 4z") },
  { href: "/publisher/posts", label: "Posts", icon: icon("M12 3a9 9 0 1 0 9 9M12 8v4l3 2") },
  { href: "/publisher/earnings", label: "Earnings", icon: icon("M3 7h18v12H3zM3 11h18M16 15h2") },
  { href: "/publisher", label: "Profile", icon: icon("M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0") },
];

/** Within thumb reach, because most people here use one hand and a phone. */
export function PublisherTabs() {
  const path = usePathname();
  const current = tabs.find((t) => path.startsWith(t.href) || (t.also && path.startsWith(t.also)))?.href;
  return (
    <nav aria-label="Publisher" className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-white pb-[env(safe-area-inset-bottom)]">
      <ul className="mx-auto flex max-w-3xl">
        {tabs.map((tab) => (
          <li key={tab.href} className="flex-1">
            <Link href={tab.href} aria-current={current === tab.href ? "page" : undefined}
              className={`flex min-h-14 flex-col items-center justify-center border-t-4 text-xs font-semibold ${current === tab.href ? "border-marigold text-indigo" : "border-transparent text-muted"}`}>
              {tab.icon}{tab.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
