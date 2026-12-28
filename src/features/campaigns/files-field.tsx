"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useFieldError, useSentValue, useSentValues } from "@/components/form";
import { Icon } from "@/components/icons";
import { fileInputStyle, upload, uploadText, type StartUpload, type UploadState } from "@/components/upload-field";

const MOST = 5;
type Ready = { path: string; video: boolean; url: string | null; name?: string };
type Item = { key: string; video: boolean; url: string | null; state: UploadState };

const fromReady = (f: Ready): Item => ({ key: f.path, video: f.video, url: f.url, state: { step: "done", path: f.path, name: f.name ?? "" } });
const busy = ({ state }: Item) => ["idle", "shrinking", "sending"].includes(state.step);

/** The campaign's images and videos, in order. The form sends the whole list, so leaving one out removes it. */
export function FilesField({ initial, carousel, start }: { initial: Ready[]; carousel: boolean; start: StartUpload }) {
  const id = useId();
  const error = useFieldError("files");
  // After an error elsewhere in the form, keep the files so nobody pays to upload them twice.
  const sent = useSentValue("files");
  const [items, setItems] = useState<Item[]>(() => ((sent ? JSON.parse(sent) : initial) as Ready[]).map(fromReady));
  const all = useSentValues();
  const [together, setTogether] = useState(all?.format ? all.format === "carousel" : carousel);
  const [note, setNote] = useState("");
  // Uploads run between renders, so they look here.
  const latest = useRef(items);
  function change(to: (now: Item[]) => Item[]) {
    latest.current = to(latest.current);
    setItems(latest.current);
  }
  const queue = useRef(Promise.resolve());

  function add(chosen: File[]) {
    const room = MOST - latest.current.length;
    const added = chosen.slice(0, room).map((file) => ({
      file, item: { key: crypto.randomUUID(), video: file.type.startsWith("video/"), url: URL.createObjectURL(file), state: { step: "idle" } } as Item,
    }));
    setNote(chosen.length > room ? `A campaign can have ${MOST}, so we left out ${chosen.length - room}.` : "");
    change((now) => [...now, ...added.map((a) => a.item)]);
    // One at a time, because making a video smaller takes all of a phone's strength.
    for (const { file, item } of added) {
      queue.current = queue.current.then(async () => {
        if (!latest.current.some((i) => i.key === item.key)) return; // taken out while it waited
        await upload(file, { megabytes: 16, shrink: true, start }, (state) => change((now) => now.map((i) => (i.key === item.key ? { ...i, state } : i))));
      });
    }
  }

  const input = useRef<HTMLInputElement>(null);
  const take = useRef(() => {
    const files = [...(input.current?.files ?? [])];
    if (input.current) input.current.value = ""; // so the same file can be chosen again
    if (files.length) add(files);
  });
  // On a slow phone files can be chosen before this code has loaded. Pick them up then.
  useEffect(() => take.current(), []);

  // Sending the form now would leave out whatever is still on its way.
  useEffect(() => {
    const form = input.current!.form!;
    const wait = (e: SubmitEvent) => {
      if (!latest.current.some(busy)) return;
      e.preventDefault();
      setNote("Wait until every file is ready, then send this again.");
      input.current!.scrollIntoView({ block: "center" });
    };
    form.addEventListener("submit", wait);
    return () => form.removeEventListener("submit", wait);
  }, []);

  const ready = items.flatMap(({ state, video, url }) => (state.step === "done" ? [{ path: state.path, name: state.name, video, url }] : []));
  const small = "inline-flex min-h-11 items-center font-medium text-plum underline";
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block font-semibold">Images and videos</label>
      <p id={`${id}-hint`} className="mb-2 text-sm text-muted">Add up to {MOST}. Videos can be up to 2 minutes, and we make large files smaller for you. Upright fits a Status best.</p>
      {items.length > 0 && (
        <ul className="panel mb-3 divide-y divide-line">
          {items.map((item, i) => {
            const label = `${item.video ? "video" : "image"} ${i + 1}`;
            return (
              <li key={item.key} className="flex gap-3 py-3">
                <Thumbnail item={item} />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold first-letter:uppercase">{label}{i === 0 && <span className="font-normal text-muted">, shown first</span>}</p>
                  <p role="status" className={`text-sm break-words ${item.state.step === "error" ? "font-semibold text-bad" : "text-muted"}`}>
                    {item.state.step === "idle" ? "Waiting" : item.state.step === "done" && !item.state.name ? "" : uploadText(item.state)}
                  </p>
                  <div className="flex gap-4">
                    {i > 0 && <button type="button" className={small} aria-label={`Show ${label} first`} onClick={() => change((now) => [item, ...now.filter((x) => x.key !== item.key)])}>Show first</button>}
                    <button type="button" className={small} aria-label={`Remove ${label}`} onClick={() => { setNote(""); change((now) => now.filter((x) => x.key !== item.key)); }}>Remove</button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <input ref={input} id={id} type="file" multiple accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime" disabled={items.length >= MOST}
        aria-describedby={`${id}-hint ${id}-note`} aria-invalid={Boolean(error)} onChange={() => take.current()} className={`${fileInputStyle} disabled:opacity-50`} />
      <p id={`${id}-note`} role="status" className="mt-1.5 font-semibold text-bad">{note || error}</p>
      <input type="hidden" name="files" value={JSON.stringify(ready)} />
      {items.length > 1 && (
        <fieldset className="mt-4">
          <legend className="mb-1 font-semibold">How should people post these?</legend>
          {([[false, "Each person picks one", "Good for trying different pictures. Each post is a single image or video."],
             [true, "Everyone posts all of them, as a carousel", "They go up one after another, in this order."]] as const).map(([value, title, text]) => (
            <label key={title} className="flex min-h-11 items-start gap-3 py-2">
              <input type="radio" name="format" value={value ? "carousel" : "choose_one"} checked={together === value} onChange={() => setTogether(value)} className="mt-0.5 size-6 shrink-0 accent-plum" />
              <span><span className="block font-medium">{title}</span><span className="block text-sm text-muted">{text}</span></span>
            </label>
          ))}
        </fieldset>
      )}
    </div>
  );
}

function Thumbnail({ item: { url, video } }: { item: Item }) {
  const look = "size-17 shrink-0 rounded-xl bg-lilac object-cover";
  if (!url) return <span className={`grid place-items-center text-plum ${look}`}><Icon name={video ? "play" : "image"} className="size-6" /></span>;
  return video ? <video src={`${url}#t=0.1`} preload="metadata" muted playsInline aria-hidden className={look} />
    // eslint-disable-next-line @next/next/no-img-element -- a private link that expires, or a file still on this device
    : <img src={url} alt="" className={look} />;
}
