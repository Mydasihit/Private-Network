import { AppShell } from "@/components/shell";

export default function StartLayout({ children }: LayoutProps<"/start">) {
  return <AppShell>{children}</AppShell>;
}
