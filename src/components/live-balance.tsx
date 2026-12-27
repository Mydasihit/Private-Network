"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { formatNaira } from "@/lib/format";
import { Icon } from "./icons";

/**
 * What a business has ready to spend. The header stays put while someone moves between pages, so this asks again
 * on every page change and when they come back to the app. Otherwise it would keep showing yesterday's money.
 */
export function LiveBalance({ advertiserId, initial, readAt }: { advertiserId: string; initial: number; readAt: number }) {
  const place = `${usePathname()}?${useSearchParams()}`;
  const [amount, setAmount] = useState(initial);
  const first = useRef(true);
  // The server sends a newer reading after something here moved money, such as sending a campaign.
  const [seen, setSeen] = useState(readAt);
  if (seen !== readAt) {
    setSeen(readAt);
    setAmount(initial);
  }

  useEffect(() => {
    let current = true;
    const load = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const response = await fetch(`/advertiser/balance/now?business=${advertiserId}`, { cache: "no-store" });
        if (!response.ok) return;
        const { available } = await response.json();
        if (current && typeof available === "number") setAmount(available);
      } catch {
        // Offline for a moment. The next page change tries again.
      }
    };
    if (first.current) first.current = false;
    else void load();
    document.addEventListener("visibilitychange", load);
    return () => {
      current = false;
      document.removeEventListener("visibilitychange", load);
    };
  }, [advertiserId, place]);

  return (
    <Link href="/advertiser/balance" aria-label={`Balance: ${formatNaira(amount)} ready to spend`}
      className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-line bg-white px-3 text-sm font-bold whitespace-nowrap text-plum tabular-nums hover:bg-wash">
      <Icon name="banknote" className="size-5 max-sm:hidden" />{formatNaira(amount)}
    </Link>
  );
}
