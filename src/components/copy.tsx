"use client";

import { useState } from "react";

/** A value people have to type somewhere else. It can still be selected by hand if copying is blocked. */
export function CopyValue({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };
  return (
    <span className="flex items-center justify-between gap-3">
      <span className="text-lg font-bold break-all tabular-nums select-all">{value}</span>
      <button type="button" onClick={copy} aria-label={`Copy ${label}`} className="min-h-11 shrink-0 px-2 font-semibold text-plum underline underline-offset-4">
        <span aria-live="polite">{copied ? "Copied" : "Copy"}</span>
      </button>
    </span>
  );
}
