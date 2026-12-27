import { AppShell } from "@/components/shell";

export default function SuspendedLayout({ children }: LayoutProps<"/suspended">) {
  return <AppShell>{children}</AppShell>;
}
