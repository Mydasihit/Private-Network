import { Suspense, type ReactNode } from "react";
import { Loading } from "@/components/ui";

/** One campaign fills the screen, with its own back button and actions. */
export default function FocusLayout({ children }: { children: ReactNode }) {
  return <Suspense fallback={<div className="mx-auto max-w-xl p-4"><Loading /></div>}>{children}</Suspense>;
}
