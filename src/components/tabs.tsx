"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon, type IconName } from "./icons";

type Tab = { href: string; label: string; icon: IconName; also?: string };
const publisher: Tab[] = [
  { href: "/publisher/feed", label: "Discover", also: "/publisher/campaigns", icon: "house" },
  { href: "/publisher/saved", label: "Saved", icon: "bookmark" },
  { href: "/publisher/posts", label: "My Posts", icon: "play" },
  { href: "/publisher/earnings", label: "Earnings", icon: "banknote" },
  { href: "/publisher", label: "Profile", icon: "user" },
];
const business: Tab[] = [
  { href: "/advertiser/campaigns/new", label: "New", icon: "plus" },
  { href: "/advertiser/balance", label: "Balance", icon: "banknote" },
  { href: "/advertiser/business", label: "Business", icon: "store" },
  { href: "/advertiser", label: "Campaigns", icon: "megaphone" },
];

/** Within thumb reach, because most people here use one hand and a phone. */
export function Tabs({ area }: { area: "publisher" | "business" }) {
  const path = usePathname();
  const tabs = area === "publisher" ? publisher : [business[3], ...business.slice(0, 3)];
  // The area's own page is the shortest address, so it only wins when nothing longer matches.
  const current = tabs.toSorted((a, b) => b.href.length - a.href.length).find((t) => path.startsWith(t.href) || (t.also && path.startsWith(t.also)))?.href;
  return (
    <nav aria-label={area === "publisher" ? "Publisher" : "Business"} className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
      <ul className="mx-auto flex max-w-3xl">
        {tabs.map((tab) => {
          const active = current === tab.href;
          return (
            <li key={tab.href} className="flex-1">
              <Link href={tab.href} aria-current={active ? "page" : undefined}
                className={`flex min-h-16 flex-col items-center justify-center gap-1 text-xs ${active ? "font-semibold text-plum" : "font-medium text-muted"}`}>
                <Icon name={tab.icon} filled={active && !["megaphone", "plus", "store", "banknote"].includes(tab.icon)} />{tab.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
