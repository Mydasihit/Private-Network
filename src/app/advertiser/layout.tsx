import { Suspense } from "react";
import { AppShell } from "@/components/shell";
import { Tabs } from "@/components/tabs";
import { getSession } from "@/lib/session";

async function BusinessTabs() {
  return (await getSession())?.advertiser ? <Tabs area="business" /> : null;
}

export default function AdvertiserLayout({ children }: LayoutProps<"/advertiser">) {
  return (
    <div className="pb-20">
      <AppShell balance>{children}</AppShell>
      <Suspense fallback={null}><BusinessTabs /></Suspense>
    </div>
  );
}
