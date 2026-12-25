"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { buttonStyles } from "@/components/ui";
import { formatDate, formatNaira } from "@/lib/format";
import { respond } from "./actions";
import { reasonText, type Opportunity } from "./types";

export function Creative({ url, video, alt }: { url: string | null; video: boolean; alt: string }) {
  if (!url) return <p className="grid min-h-40 place-items-center bg-wash p-6 text-center text-muted">The preview did not load. Reload the page.</p>;
  return video
    // Nothing downloads until someone presses play, to save data.
    ? <video src={url} controls preload="none" className="aspect-square max-h-[28rem] w-full bg-ink" />
    // eslint-disable-next-line @next/next/no-img-element -- a private link that expires, so it cannot be optimised ahead of time
    : <img src={url} alt={alt} loading="lazy" decoding="async" className="aspect-square max-h-[28rem] w-full bg-wash object-contain" />;
}

export function SaveButton({ id, saved }: { id: string; saved: boolean }) {
  const [state, setState] = useState({ saved, error: "" });
  const [pending, start] = useTransition();
  const toggle = () => start(async () => {
    const { error } = await respond(id, state.saved ? "unsave" : "save");
    setState(error ? { ...state, error } : { saved: !state.saved, error: "" });
  });
  return (
    <>
      <button type="button" onClick={toggle} disabled={pending} aria-pressed={state.saved} className={buttonStyles.secondary}>{state.saved ? "Saved" : "Save"}</button>
      {state.error && <p role="alert" className="basis-full font-semibold text-bad">{state.error}</p>}
    </>
  );
}

export function CampaignCard({ item }: { item: Opportunity }) {
  const href = item.placementId ? `/publisher/posts/${item.placementId}` : `/publisher/campaigns/${item.id}`;
  return (
    <article className="overflow-hidden rounded-lg border border-line">
      <div className="flex items-start justify-between gap-4 p-4">
        <div>
          <p className="font-bold">{item.business}</p>
          <h2><Link href={href} className="hover:underline">{item.name}</Link></h2>
        </div>
        <p className="shrink-0 rounded-lg bg-marigold px-3 py-1.5 font-bold tabular-nums">{formatNaira(item.reward)}</p>
      </div>
      <Creative url={item.previewUrl} video={item.video} alt={`${item.name} by ${item.business}`} />
      <div className="space-y-2 p-4">
        <p className="text-sm font-semibold text-indigo">{reasonText(item.reasons)}</p>
        {item.description && <p className="line-clamp-3">{item.description}</p>}
        <p className="text-sm text-muted">
          WhatsApp Status. {item.available ? `${item.placesLeft.toLocaleString("en-NG")} ${item.placesLeft === 1 ? "place" : "places"} left, until ${formatDate(item.ends)}` : "No longer available"}
        </p>
        <div className="flex flex-wrap gap-3 pt-2">
          {(item.available || item.placementId) && <Link href={href} className={`${buttonStyles.primary} flex-1`}>{item.placementId ? "Open my post" : "Publish"}</Link>}
          <SaveButton id={item.id} saved={item.saved} />
        </div>
      </div>
    </article>
  );
}
