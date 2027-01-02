"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { clamp, ease, landing, mix, stageAt } from "./poses";
import type { StoryScene } from "./scene";

const stages = [
  { title: "Your Status is worth something", text: "Businesses pay people like you to share their offers on WhatsApp Status, with contacts who already trust you." },
  { title: "Pick what fits", text: "See the content, the rules and the reward before you say yes." },
  { title: "Share it yourself", text: "Nothing is ever posted for you. Your Status carries it to people who already know you." },
  { title: "Send proof, get paid", text: "We check a screenshot, add the reward to your earnings, and pay your bank when you ask." },
  { title: "Start with the people you already know", text: "Create your account, then tell us where your contacts live and what they like, so we can show you what fits." },
];

/** Must match the media query in story.css. Without it, the story is a plain page of five pictures. */
const SCROLLS = "(prefers-reduced-motion: no-preference) and (scripting: enabled)";
const TALL = "(max-width: 899px) and (orientation: portrait)";

/** The signed-out home page's story. Scrolling moves one offer from a business to a reward, and ends on the sign-up button. */
export function Story({ header }: { header: ReactNode }) {
  const root = useRef<HTMLElement>(null);

  useEffect(() => {
    const story = root.current!;
    const find = <T extends HTMLElement>(selector: string) => story.querySelector<T>(selector)!;
    const [view, frame, canvas, button, night, dawn] = [".story-view", ".story-frame", "canvas", ".story-button", ".story-night", ".story-dawn"].map((s) => find(s));
    const copies = [...story.querySelectorAll<HTMLElement>(".story-stage")];
    const words = copies.map((copy) => copy.querySelector<HTMLElement>(".story-words")!);
    const scrolls = matchMedia(SCROLLS), tall = matchMedia(TALL);

    let scene: StoryScene | null = null;
    let ended = false, loading = false, onScreen = true, tick = 0, before = 0, slow = 0;
    let stage = -1, current = 0;
    let rest = { left: 0, top: 0, width: 0, height: 0 }, end = rest;

    function measure() {
      const isTall = tall.matches;
      const box = { left: frame.offsetLeft, top: frame.offsetTop, size: frame.offsetWidth };
      const target = landing(isTall);
      button.style.cssText = "";
      rest = { left: button.offsetLeft, top: button.offsetTop, width: button.offsetWidth, height: button.offsetHeight };
      // On a very small screen the button stays big enough to press, centred on its place.
      const width = Math.max(168, target.width * box.size), height = Math.max(42, target.height * box.size);
      end = {
        left: box.left + (target.left + target.width / 2) * box.size - width / 2,
        top: box.top + (target.top + target.height / 2) * box.size - height / 2,
        width, height,
      };
      scene?.resize(canvas.clientWidth, canvas.clientHeight, box);
      stage = -1;
      wake();
    }

    function show(next: number) {
      if (Math.abs(next - stage) < 0.0002) return;
      stage = next;
      const nearest = Math.round(stage);
      copies.forEach((copy, i) => {
        copy.toggleAttribute("data-on", i === nearest);
        words[i].style.opacity = String(1 - ease(Math.abs(stage - i), 0.1, 0.27));
        words[i].style.transform = `translateY(${((i - stage) * 28).toFixed(1)}px)`;
      });
      night.style.opacity = String(ease(stage, 1.1, 1.8) * (1 - ease(stage, 2.5, 3)));
      dawn.style.opacity = String(ease(stage, 3.25, 3.7));
      story.toggleAttribute("data-dawn", stage > 3.48);
      // The button leaves its place under the words and lands on the phone's own screen.
      const fly = ease(stage, 3.3, 3.96);
      button.style.transform = `translate(${mix(0, end.left - rest.left, fly).toFixed(2)}px, ${mix(0, end.top - rest.top, fly).toFixed(2)}px)`;
      button.style.width = fly ? `${mix(rest.width, end.width, fly).toFixed(2)}px` : "";
      button.style.height = fly ? `${mix(rest.height, end.height, fly).toFixed(2)}px` : "";
      scene?.render(stage, tall.matches);
    }

    function step(now: number) {
      tick = 0;
      const gap = before ? now - before : 16;
      before = now;
      const box = story.getBoundingClientRect();
      const goal = clamp(-box.top / Math.max(1, box.height - view.offsetHeight));
      current += (goal - current) * (1 - Math.exp(-Math.min(gap, 64) / 85));
      if (Math.abs(goal - current) < 0.0004) current = goal;
      show(stageAt(current));
      if (current === goal) { before = 0; return; }
      // Many slow frames in a row: draw fewer pixels.
      if (scene && gap > 24 && gap < 200) slow++; else slow = Math.max(0, slow - 1);
      if (slow > 14) { slow = 0; scene?.lighten(); stage = -1; }
      wake();
    }
    const wake = () => { if (!tick && onScreen && scrolls.matches) tick = requestAnimationFrame(step); };

    async function load() {
      const { connection } = navigator as Navigator & { connection?: { saveData?: boolean } };
      if (loading || !scrolls.matches || connection?.saveData) return; // The pictures tell the story instead.
      loading = true;
      try {
        const { createScene } = await import("./scene");
        const made = await createScene(canvas as HTMLCanvasElement);
        if (ended) return made.dispose();
        scene = made;
        measure();
        story.setAttribute("data-live", "");
      } catch (error) {
        // No WebGL, or it did not download. The pictures stay.
        console.info("The 3D scene is off.", error);
      }
    }

    function begin() {
      if (scrolls.matches) { measure(); idle(); return; }
      // Back to the plain page.
      story.removeAttribute("data-dawn");
      for (const item of [button, night, dawn, ...words]) item.style.cssText = "";
    }
    const idle = () => ("requestIdleCallback" in window ? requestIdleCallback(load, { timeout: 1500 }) : setTimeout(load, 300));
    const lost = (event: Event) => { event.preventDefault(); scene = null; story.removeAttribute("data-live"); };

    const sizes = new ResizeObserver(() => { if (scrolls.matches) measure(); });
    const seen = new IntersectionObserver(([entry]) => { onScreen = entry.isIntersecting; wake(); });
    sizes.observe(view);
    seen.observe(story);
    addEventListener("scroll", wake, { passive: true });
    scrolls.addEventListener("change", begin);
    canvas.addEventListener("webglcontextlost", lost);
    begin();
    return () => {
      ended = true;
      cancelAnimationFrame(tick);
      sizes.disconnect();
      seen.disconnect();
      removeEventListener("scroll", wake);
      scrolls.removeEventListener("change", begin);
      canvas.removeEventListener("webglcontextlost", lost);
      scene?.dispose();
    };
  }, []);

  return (
    <section ref={root} className="story" aria-label="How Private Network works">
      <div className="story-view">
        <div className="story-night" />
        <div className="story-dawn" />
        <canvas aria-hidden />
        <div className="story-ui">
          <div className="story-frame" />
          <div className="story-header">{header}</div>
          {stages.map(({ title, text }, i) => {
            const Heading = i ? "h2" : "h1";
            return (
              <div key={title} className="story-stage" data-on={i === 0 ? "" : undefined}>
                <picture>
                  <source media={TALL} srcSet={`/story/tall-${i}.webp`} />
                  {/* A plain img: already sized and compressed, and shown before scripts run. */}
                  <img className="story-still" src={`/story/wide-${i}.webp`} alt="" width={1200} height={1200} loading={i ? "lazy" : "eager"} fetchPriority={i ? "auto" : "high"} />
                </picture>
                <div className="story-words"><Heading>{title}</Heading><p>{text}</p>{i === 0 && <p className="story-cue">Scroll to follow one post</p>}</div>
              </div>
            );
          })}
          <a href="/sign-up" className="story-button">Create an account</a>
        </div>
      </div>
    </section>
  );
}
