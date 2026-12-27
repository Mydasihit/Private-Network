"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { buttonStyles } from "@/components/ui";
import { moreCampaigns } from "./actions";
import { CampaignCard } from "./card";
import type { Opportunity } from "./types";

/** Loads more as you reach the end. The button stays, so a dropped connection never strands anyone. */
export function Feed({ first, page, filter }: { first: Opportunity[]; page: number; filter: { search?: string; category?: string } }) {
  const [items, setItems] = useState(first);
  const [state, setState] = useState<"idle" | "loading" | "error" | "end">(first.length < page ? "end" : "idle");
  const busy = useRef(false);
  const end = useRef<HTMLDivElement>(null);
  const count = items.length;

  const load = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    setState("loading");
    try {
      const next = await moreCampaigns(count, filter);
      setItems((all) => [...all, ...next.filter((n) => !all.some((a) => a.id === n.id))]);
      setState(next.length < page ? "end" : "idle");
    } catch {
      setState("error");
    } finally {
      busy.current = false;
    }
  }, [count, page, filter]);

  useEffect(() => {
    if (state !== "idle" || !end.current) return;
    const watcher = new IntersectionObserver(([e]) => { if (e.isIntersecting) void load(); }, { rootMargin: "600px" });
    watcher.observe(end.current);
    return () => watcher.disconnect();
  }, [state, load]);

  return (
    <div className="mx-auto max-w-xl space-y-4">
      {items.map((item) => <CampaignCard key={item.id} item={item} />)}
      <div ref={end} role="status" className="text-center text-muted">
        {state === "loading" && "Loading more"}
        {state === "end" && "That is everything for now."}
        {(state === "error" || state === "idle") && (
          <>
            {state === "error" && <p className="mb-2">Could not load more. Check your connection.</p>}
            <button type="button" onClick={load} className={buttonStyles.secondary}>Load more</button>
          </>
        )}
      </div>
    </div>
  );
}
