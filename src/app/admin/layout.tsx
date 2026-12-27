import { Suspense } from "react";
import { AdminNav, type NavItem } from "@/components/admin-nav";
import { Icon } from "@/components/icons";
import { Menu } from "@/components/menu";
import { Account, Brand } from "@/components/shell";
import { Loading } from "@/components/ui";
import { getSession, type Permission } from "@/lib/session";

/** Work on the left, the page on the right. On a phone the menu opens over the page instead. */
export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <div className="min-h-dvh lg:pl-60">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col overflow-y-auto bg-night text-white lg:flex">
        <div className="hero px-5 py-3 [--color-plum:#fff]"><Brand /></div>
        <Suspense><Sections /></Suspense>
      </aside>
      <header className="sticky top-0 z-20 flex min-h-17 items-center gap-2 border-b border-line bg-white px-4 lg:px-8">
        <div className="lg:hidden">
          <Menu label="Admin menu" trigger={<span className="grid size-11 place-items-center text-plum"><Icon name="menu" /></span>}>
            <div className="fixed inset-y-0 left-0 z-30 w-72 max-w-[85vw] overflow-y-auto bg-night text-white shadow-2xl">
              <div className="hero px-5 py-3 [--color-plum:#fff]"><Brand /></div>
              <Suspense><Sections /></Suspense>
            </div>
          </Menu>
        </div>
        <div className="min-w-0 flex-1"><Suspense><Search /></Suspense></div>
        <Suspense fallback={<div className="min-h-11" />}><Account /></Suspense>
      </header>
      <main className="mx-auto max-w-3xl px-4 pt-6 pb-12 has-[[data-wide]]:max-w-6xl lg:px-8"><Suspense fallback={<Loading />}>{children}</Suspense></main>
    </div>
  );
}

const sections: (NavItem & { needs: Permission[] })[] = [
  { href: "/admin", label: "Dashboard", icon: "layout-dashboard", needs: ["finance.read", "campaigns.review"] },
  { href: "/admin/reviews", label: "Reviews", icon: "shield-check", also: "/admin/cases", needs: ["publishers.verify", "advertisers.verify"] },
  { href: "/admin/campaigns", label: "Campaigns", icon: "megaphone", needs: ["campaigns.review"] },
  { href: "/admin/placements", label: "Proof", icon: "image", needs: ["placements.review"] },
  { href: "/admin/disputes", label: "Disputes", icon: "flag", needs: ["disputes.manage"] },
  { href: "/admin/people", label: "People", icon: "users", needs: ["publishers.read"] },
  { href: "/admin/money", label: "Money", icon: "banknote", needs: ["finance.read"] },
  { href: "/admin/topups", label: "Top-ups", icon: "arrow-down-left", needs: ["withdrawals.manage"] },
  { href: "/admin/withdrawals", label: "Withdrawals", icon: "arrow-up-right", needs: ["withdrawals.manage"] },
  { href: "/admin/team", label: "Team", icon: "user", needs: ["roles.manage"] },
  { href: "/admin/files", label: "Old files", icon: "folder", needs: ["files.delete"] },
  { href: "/admin/settings", label: "Settings", icon: "settings", needs: ["settings.manage"] },
];

async function Sections() {
  const session = await getSession();
  if (!session) return null;
  const items = sections.filter((s) => s.needs.some((p) => session.permissions.includes(p))).map(({ href, label, icon, also }) => ({ href, label, icon, also }));
  return <AdminNav items={items} />;
}

async function Search() {
  const session = await getSession();
  if (!session?.permissions.includes("publishers.read")) return null;
  return (
    <form action="/admin/people" role="search" className="flex max-w-md items-center gap-2 text-muted">
      <Icon name="search" className="size-5 max-sm:hidden" />
      <input name="q" type="search" aria-label="Search publishers" placeholder="Search publishers" className="min-h-11 w-full min-w-0 rounded-xl bg-transparent px-2 text-base text-ink placeholder:text-muted" />
    </form>
  );
}
