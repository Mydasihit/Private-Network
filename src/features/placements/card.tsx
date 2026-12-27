"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Icon, VerifiedMark, WhatsAppIcon } from "@/components/icons";
import { Avatar, buttonStyles } from "@/components/ui";
import { formatNaira } from "@/lib/format";
import { respond } from "./actions";
import { blockText, type Opportunity } from "./types";

export function Creative({ url, video, alt }: { url: string | null; video: boolean; alt: string }) {
  if (!url) return <p className="grid min-h-40 place-items-center bg-wash p-6 text-center text-muted">The preview did not load. Reload the page.</p>;
  return video
    // Nothing downloads until someone presses play, to save data.
    ? <video src={url} controls preload="none" className="aspect-square max-h-[28rem] w-full bg-ink" />
    // eslint-disable-next-line @next/next/no-img-element -- a private link that expires, so it cannot be optimised ahead of time
    : <img src={url} alt={alt} loading="lazy" decoding="async" className="max-h-[32rem] min-h-40 w-full bg-wash object-contain" />;
}

/** Fills its frame, so parts can be cut off. The whole file is always shown before anyone accepts. */
export function Cover({ url, video, className }: { url: string | null; video: boolean; className: string }) {
  if (video || !url) {
    return <div className={`hero grid place-items-center ${className}`}>{video ? <span className="grid size-14 place-items-center rounded-full bg-white/20"><Icon name="play" filled className="size-7" /></span> : <Icon name="image" className="size-10" />}</div>;
  }
  // eslint-disable-next-line @next/next/no-img-element -- a private link that expires, so it cannot be optimised ahead of time
  return <img src={url} alt="" loading="lazy" decoding="async" className={`bg-lilac object-cover ${className}`} />;
}

export function SaveButton({ id, saved, look }: { id: string; saved: boolean; look: "overlay" | "full" }) {
  const [state, setState] = useState({ saved, error: "" });
  const [pending, start] = useTransition();
  const toggle = () => start(async () => {
    const { error } = await respond(id, state.saved ? "unsave" : "save");
    setState(error ? { ...state, error } : { saved: !state.saved, error: "" });
  });
  const icon = <Icon name="bookmark" filled={state.saved} className={look === "full" ? "size-5" : "size-6"} />;
  return (
    <>
      <button type="button" onClick={toggle} disabled={pending} aria-pressed={state.saved} aria-label={look === "overlay" ? (state.saved ? "Saved" : "Save for later") : undefined}
        className={look === "full" ? `${buttonStyles.secondary} w-full gap-1.5! px-2! text-sm! whitespace-nowrap` : "grid size-11 place-items-center rounded-full bg-ink/45 text-white"}>
        {icon}{look === "full" && (state.saved ? "Saved" : "Save for later")}
      </button>
      {state.error && <p role="alert" className="absolute inset-x-3 bottom-3 rounded-xl bg-bad-wash p-3 font-semibold text-bad">{state.error}</p>}
    </>
  );
}

export function BusinessLine({ item, className }: { item: Opportunity; className?: string }) {
  return (
    <div className={className}>
      <p className="flex items-center gap-1.5"><span className="truncate">{item.business}</span>{item.verified && <VerifiedMark />}</p>
      {item.city && <p className="flex items-center gap-1 text-sm font-normal text-muted"><Icon name="map-pin" className="size-4" />{item.city}</p>}
    </div>
  );
}

export function MatchBadge({ match }: { match: number | null }) {
  if (match === null) return null;
  const good = match >= 75;
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium tabular-nums ${good ? "bg-good-wash text-good" : "bg-lilac text-plum"}`}>
      {good && <span className="grid size-4 place-items-center rounded-full bg-good text-white"><Icon name="check" className="size-3" /></span>}{match}% match
    </span>
  );
}

export function CampaignCard({ item }: { item: Opportunity }) {
  const href = item.placementId ? `/publisher/posts/${item.placementId}` : `/publisher/campaigns/${item.id}`;
  const blocked = item.available && !item.placementId && blockText(item);
  return (
    <article className="overflow-hidden rounded-2xl border border-line bg-white shadow-card">
      <div className="space-y-2 p-3 pb-2.5">
        <div className="flex items-start gap-2.5">
          <Avatar name={item.business} />
          <BusinessLine item={item} className="min-w-0 flex-1 font-semibold" />
          <MatchBadge match={item.match} />
        </div>
        <div>
          <h2><Link href={href} className="hover:underline">{item.name}</Link></h2>
          {item.description && <p className="line-clamp-2 text-[0.9375rem] leading-snug">{item.description}</p>}
          {blocked && <p className="mt-1 text-sm leading-snug font-medium text-muted">{blocked}</p>}
        </div>
      </div>
      <div className="relative px-1.5">
        <Cover url={item.previewUrl} video={item.video} className="aspect-[5/2] w-full rounded-2xl" />
        <div className="absolute right-4 bottom-2.5"><SaveButton id={item.id} saved={item.saved} look="overlay" /></div>
      </div>
      <div className="flex items-center gap-2 p-3">
        <p className="shrink-0 text-xs font-semibold text-plum"><span className="block text-lg leading-tight font-bold tabular-nums">{formatNaira(item.reward)}</span>per post</p>
        <p className="flex min-w-0 flex-1 items-center gap-1.5 border-l border-line pl-2 text-[0.6875rem] leading-tight"><WhatsAppIcon className="size-5" />WhatsApp Status</p>
        {item.available || item.placementId
          ? <Link href={href} className="action inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-2xl px-3 text-[0.8125rem] font-medium text-white">{item.placementId ? "Open my post" : "View opportunity"}<Icon name="arrow-right" className="size-4 max-[379px]:hidden" /></Link>
          : <span className="shrink-0 text-sm font-medium text-muted">No longer available</span>}
      </div>
    </article>
  );
}
