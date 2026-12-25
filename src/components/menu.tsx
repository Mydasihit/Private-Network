"use client";

import { useEffect, useRef, type ReactNode } from "react";

/** Opens without scripts. With them, it also closes on a choice, a tap elsewhere or Escape. */
export function Menu({ label, trigger, children }: { label: string; trigger: ReactNode; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const close = (event: Event) => {
      const menu = ref.current;
      if (!menu?.open) return;
      if (event instanceof KeyboardEvent) {
        if (event.key !== "Escape") return;
        menu.querySelector("summary")?.focus();
      } else if (menu.contains(event.target as Node) && !(event.target as Element).closest("a")) return;
      menu.open = false;
    };
    document.addEventListener("click", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("click", close);
      document.removeEventListener("keydown", close);
    };
  }, []);
  return (
    <details ref={ref} className="relative">
      <summary aria-label={label} className="list-none rounded-full [&::-webkit-details-marker]:hidden">{trigger}</summary>
      {children}
    </details>
  );
}
