"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Icon, VerifiedMark, WhatsAppIcon } from "@/components/icons";
import { Avatar, Badge, buttonStyles } from "@/components/ui";
import { formatNaira } from "@/lib/format";
import { respond } from "./actions";
import { Gallery } from "./preview";
import { blockText, mostToEarn, placementStatus, type Opportunity } from "./types";

export function Creative({ url, video, alt }: { url: string | null; video: boolean; alt: string }) {
  if (!url) return <p className="grid min-h-40 place-items-center bg-wash p-6 text-center text-muted">The preview did not load. Reload the page.</p>;
  return video
    // Only enough downloads to show the opening frame, to save data.
    ? <video src={`${url}#t=0.1`} controls playsInline preload="metadata" className="aspect-square max-h-[28rem] w-full bg-ink" />
    // eslint-disable-next-line @next/next/no-img-element -- a private link that expires, so it cannot be optimised ahead of time
    : <img src={url} alt={alt} loading="lazy" decoding="async" className="max-h-[32rem] min-h-40 w-full bg-wash object-contain" />;
}

/** Everything in a carousel, numbered in the order it is posted. */
export function CarouselFiles({ files, name }: { files: Opportunity["files"]; name: string }) {
  return (
    <ol className="grid grid-cols-2 gap-2 p-2">
      {files.map((file, i) => {
        const label = `${file.video ? "Video" : "Image"} ${i + 1}`;
        return <li key={file.id} className="overflow-hidden rounded-xl border border-line"><Creative url={file.url} video={file.video} alt={`${label}, ${name}`} /><p className="px-3 py-2">{label}</p></li>;
      })}
    </ol>
  );
}

/** `form` is the id of the accept form, which sits in the bar at the bottom of the screen. Without it, there is nothing to choose yet. */
export function FileChoice({ files, name, form }: { files: Opportunity["files"]; name: string; form?: string }) {
  const [chosen, setChosen] = useState(files[0].id);
  return (
    <fieldset className="grid grid-cols-2 gap-2 p-2">
      <legend className="px-3 pt-3 font-semibold">{form ? "Choose the one you will post" : "You post one of these"}</legend>
      {files.map((file, i) => {
        const label = `${file.video ? "Video" : "Image"} ${i + 1}`;
        return (
          <div key={file.id} className="flex flex-col justify-between overflow-hidden rounded-xl border-2 border-line has-checked:border-plum">
            <Creative url={file.url} video={file.video} alt={`${label}, ${name}`} />
            {form ? (
              <label className="flex min-h-12 cursor-pointer items-center gap-2 px-3 font-medium">
                <input type="radio" name="file" value={file.id} form={form} checked={chosen === file.id} onChange={() => setChosen(file.id)} className="size-5 accent-plum" />{label}
              </label>
            ) : <p className="px-3 py-2">{label}</p>}
          </div>
        );
      })}
    </fieldset>
  );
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
  const [label, tone] = item.post ? placementStatus(item.post) : ["", "plain" as const];
  const pay = mostToEarn(item);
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
          {item.post && <p className="mt-1.5 flex flex-wrap items-center gap-2 text-sm font-medium">You accepted this<Badge label={label} tone={tone} /></p>}
          {blocked && <p className="mt-1 text-sm leading-snug font-medium text-muted">{blocked}</p>}
        </div>
      </div>
      <div className="relative px-1.5">
        <div className="overflow-hidden rounded-2xl"><Gallery files={item.files} name={item.name} className="aspect-[3/2] w-full" /></div>
        {/* Clear of the video's own controls. */}
        <div className={`absolute right-4 ${item.files.some((f) => f.video) ? "top-2.5" : "bottom-2.5"}`}><SaveButton id={item.id} saved={item.saved} look="overlay" /></div>
      </div>
      <div className="flex items-center gap-2 p-3">
        <p className="shrink-0 text-xs font-semibold text-plum">{pay.upTo && <span className="block">Up to</span>}<span className="block text-lg leading-tight font-bold tabular-nums">{formatNaira(pay.total)}</span>{!pay.upTo && "per post"}</p>
        <p className="flex min-w-0 flex-1 items-center gap-1.5 border-l border-line pl-2 text-[0.6875rem] leading-tight"><WhatsAppIcon className="size-5 max-[379px]:hidden" />WhatsApp Status</p>
        {item.available || item.placementId
          ? <Link href={href} className="action inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-2xl px-3 text-[0.8125rem] font-medium text-white">{item.placementId ? "Open my post" : "View opportunity"}<Icon name="arrow-right" className="size-4 max-[379px]:hidden" /></Link>
          : <span className="shrink-0 text-sm font-medium text-muted">No longer available</span>}
      </div>
    </article>
  );
}
