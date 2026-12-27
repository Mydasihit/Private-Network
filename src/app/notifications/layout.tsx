import { AppShell } from "@/components/shell";

export default function Layout({ children }: LayoutProps<"/notifications">) {
  return <AppShell balance>{children}</AppShell>;
}
