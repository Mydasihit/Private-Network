"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { Icon } from "@/components/icons";

/** Fills its frame, so parts can be cut off. The whole file is always shown before anyone accepts. */
export function Cover({ url, video, className }: { url: string | null; video: boolean; className: string }) {
  if (video || !url) {
    return <div className={`hero grid place-items-center ${className}`}>{video ? <span className="grid size-14 place-items-center rounded-full bg-white/20"><Icon name="play" filled className="size-7" /></span> : <Icon name="image" className="size-10" />}</div>;
  }
  // eslint-disable-next-line @next/next/no-img-element -- a private link that expires, so it cannot be optimised ahead of time
  return <img src={url} alt="" loading="lazy" decoding="async" className={`bg-lilac object-cover ${className}`} />;
}

type GalleryFile = { id: string; url: string | null; video: boolean };
type Look = { name: string; className: string; playingClassName?: string };

/** Every file of a campaign, one at a time. People swipe between them. */
export function Gallery({ files, name, ...look }: Look & { files: GalleryFile[] }) {
  const row = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(0);
  if (files.length < 2) return <Preview file={files[0]} name={name} {...look} />;
  const go = (step: number) => row.current!.scrollTo({ left: (shown + step) * row.current!.clientWidth, behavior: "smooth" });
  const arrow = "absolute top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-ink/45 text-white";
  return (
    <div className="relative" role="group" aria-label={`${files.length} images and videos for ${name}`}>
      <div ref={row} onScroll={(e) => setShown(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
        className="flex snap-x snap-mandatory items-start overflow-x-auto [scrollbar-width:none]">
        {files.map((file, i) => <div key={file.id} className="w-full shrink-0 snap-center"><Preview file={file} name={`${name}, ${i + 1} of ${files.length}`} {...look} /></div>)}
      </div>
      <p className="absolute top-3 left-1/2 -translate-x-1/2 rounded-full bg-ink/55 px-2.5 py-0.5 text-sm font-medium text-white tabular-nums">{shown + 1} of {files.length}</p>
      {shown > 0 && <button type="button" aria-label="Previous" onClick={() => go(-1)} className={`${arrow} left-2`}><Icon name="arrow-left" className="size-5" /></button>}
      {shown < files.length - 1 && <button type="button" aria-label="Next" onClick={() => go(1)} className={`${arrow} right-2`}><Icon name="arrow-right" className="size-5" /></button>}
    </div>
  );
}

/** The picture, or a frame of the video that plays where it is. */
function Preview({ file, name, className, playingClassName }: Look & { file: GalleryFile | undefined }) {
  return file?.video && file.url ? <Player url={file.url} name={name} className={className} playingClassName={playingClassName} /> : <Cover url={file?.url ?? null} video={Boolean(file?.video)} className={className} />;
}

function Player({ url, name, className, playingClassName = "" }: Look & { url: string }) {
  const frame = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [near, setNear] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);

  // To save data, nothing downloads until the video is close to the screen, and then only enough to show a frame.
  useLayoutEffect(() => {
    const player = video.current;
    const watcher = new IntersectionObserver(([e]) => { if (e.isIntersecting) setNear(true); else player?.pause(); }, { rootMargin: "200px" });
    watcher.observe(frame.current!);
    // Next keeps a page you leave in memory, where the sound would go on.
    return () => { watcher.disconnect(); player?.pause(); };
  }, []);

  function play() {
    const player = video.current!;
    setPlaying(true);
    player.currentTime = 0;
    player.play().catch(() => {}); // A file that cannot play is reported by onError.
  }

  function pauseOthers() {
    document.querySelectorAll("video").forEach((other) => { if (other !== video.current) other.pause(); });
  }

  return (
    <div ref={frame} className={`relative overflow-hidden ${playing && !failed ? `bg-ink ${playingClassName}` : `hero ${className}`}`}>
      {/* One second in, because many videos open on black. */}
      <video ref={video} src={near ? `${url}#t=1` : undefined} preload="metadata" playsInline controls={playing} aria-label={`Video for ${name}`}
        onPlay={pauseOthers} onError={() => setFailed(true)}
        className={failed ? "hidden" : playing ? "max-h-[70svh] w-full" : "size-full object-cover"} />
      {failed ? <p role="alert" className="absolute inset-0 grid place-items-center p-6 text-center font-medium">The video did not load. Reload the page to try again.</p>
        : !playing && (
          <button type="button" onClick={play} aria-label={`Play the video for ${name}`} className="absolute inset-0 grid place-items-center">
            <span className="grid size-14 place-items-center rounded-full bg-ink/55 text-white"><Icon name="play" filled className="size-7" /></span>
          </button>
        )}
    </div>
  );
}
