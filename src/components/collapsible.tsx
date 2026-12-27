"use client";

import { type ReactNode, useLayoutEffect, useRef } from "react";
import { Icon } from "./icons";

export function Collapsible({ title, children }: { title: string; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  // Next keeps a page you leave in memory, so close this to find it closed again.
  useLayoutEffect(() => {
    const details = ref.current;
    return () => { if (details) details.open = false; };
  }, []);
  return (
    <details ref={ref} className="panel group">
      <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-4 hover:text-plum [&::-webkit-details-marker]:hidden">
        <h2>{title}</h2>
        <Icon name="chevron-down" className="size-5 text-plum transition-transform group-open:rotate-180 motion-reduce:transition-none" />
      </summary>
      <div className="border-t border-line">{children}</div>
    </details>
  );
}
