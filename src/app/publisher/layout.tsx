import { Suspense } from "react";
import { AppShell } from "@/components/shell";
import { PublisherTabs } from "@/components/tabs";

export default function PublisherLayout({ children }: LayoutProps<"/publisher">) {
  return (
    <div className="pb-20">
      <AppShell>{children}</AppShell>
      <Suspense fallback={null}><PublisherTabs /></Suspense>
    </div>
  );
}
