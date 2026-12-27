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

/** The picture, or a frame of the video that plays where it is. */
export function Preview({ url, video, name, className, playingClassName }: { url: string | null; video: boolean; name: string; className: string; playingClassName?: string }) {
  return video && url ? <Player url={url} name={name} className={className} playingClassName={playingClassName} /> : <Cover url={url} video={video} className={className} />;
}

function Player({ url, name, className, playingClassName = "" }: { url: string; name: string; className: string; playingClassName?: string }) {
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
