import { Suspense, type ReactNode } from "react";
import { AppShell } from "@/components/shell";
import { Tabs } from "@/components/tabs";

export default function PublisherLayout({ children }: { children: ReactNode }) {
  return (
    <div className="pb-20">
      <AppShell>{children}</AppShell>
      <Suspense fallback={null}><Tabs area="publisher" /></Suspense>
    </div>
  );
}
