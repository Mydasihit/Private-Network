"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon, type IconName } from "./icons";

export type NavItem = { href: string; label: string; icon: IconName; also?: string };

export function AdminNav({ items }: { items: NavItem[] }) {
  const path = usePathname();
  const inside = (base?: string) => Boolean(base) && (path === base || path.startsWith(`${base}/`));
  // Every address starts with the dashboard's, so that one only counts when it is the whole address.
  const current = items.find((i) => i.href !== "/admin" && (inside(i.href) || inside(i.also)))?.href ?? (path === "/admin" ? path : undefined);
  return (
    <nav aria-label="Admin" className="py-4">
      <ul>
        {items.map((item) => (
          <li key={item.href}>
            <Link href={item.href} aria-current={current === item.href ? "page" : undefined}
              className={`flex min-h-12 items-center gap-3 border-l-4 px-5 font-medium focus-visible:-outline-offset-4 ${current === item.href ? "border-[#e879c9] bg-white/10 text-white" : "border-transparent text-white/75 hover:bg-white/5 hover:text-white"}`}>
              <Icon name={item.icon} className="size-5" />{item.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
