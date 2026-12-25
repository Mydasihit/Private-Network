"use client";

import { buttonStyles } from "@/components/ui";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto max-w-xl px-4 py-16">
      <h1>This page did not load</h1>
      <p className="mt-2 mb-6 text-muted">Check your connection, then try again. Nothing you saved is lost.</p>
      <button onClick={reset} className={buttonStyles.primary}>Try again</button>
    </main>
  );
}
