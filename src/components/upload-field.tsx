"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useSentValue } from "./form";

export type UploadState = { step: "idle" } | { step: "shrinking"; percent: number } | { step: "sending"; percent: number } | { step: "done"; path: string; name: string } | { step: "error"; text: string };

/** Phone photos are far larger than a Status shows. Shrinking them first saves data for everyone who sees them. */
async function shrinkImage(file: File) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size < 400 * 1024) return file;
  try {
    const image = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(image.width * scale);
    canvas.height = Math.round(image.height * scale);
    const context = canvas.getContext("2d")!;
    context.fillStyle = "#fff"; // JPEG has no transparency
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    image.close();
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.85));
    return blob && blob.size < file.size ? new File([blob], file.name, { type: "image/jpeg" }) : file;
  } catch {
    return file; // an old phone that cannot do this still gets to upload
  }
}

const VIDEO_LIMIT = 4; // MB. Smaller videos go as they are.

/** The video to send, or what to tell the person. The code for this is large, so it only loads when it is needed. */
async function prepareVideo(file: File, megabytes: number, progress: (percent: number) => void): Promise<File | string> {
  const size = file.size / 1024 / 1024;
  const usable = file.type === "video/mp4" && size <= megabytes;
  if (usable && size <= VIDEO_LIMIT) return file;
  const tools = await import("@/lib/shrink-video").catch(() => null);
  try {
    if (!tools) throw new Error("Could not load");
    progress(0);
    const small = await tools.shrinkVideo(file, megabytes, progress);
    if (small.size <= megabytes * 1024 * 1024) return usable && small.size > file.size * 0.9 ? file : small;
  } catch (error) {
    if (usable) return file;
    if (tools && error instanceof tools.TooLong) return `This video is too long to fit in ${megabytes} MB. Cut it to under 2 minutes.`;
    console.error("Could not shrink a video", error);
  }
  return usable ? file : `We could not make this video smaller here. Try Chrome on a newer phone or computer, or choose an MP4 under ${megabytes} MB.`;
}

export const send = (url: string, file: File, progress: (percent: number) => void) =>
  new Promise<void>((resolve, reject) => {
    // fetch cannot report upload progress, which matters on a slow connection.
    const request = new XMLHttpRequest();
    request.open("PUT", url);
    request.setRequestHeader("content-type", file.type);
    request.upload.onprogress = (e) => progress(Math.round((e.loaded / e.total) * 100));
    request.onload = () => (request.status < 300 ? resolve() : reject(new Error(`Upload failed: ${request.status}`)));
    request.onerror = () => reject(new Error("Upload failed"));
    request.send(file);
  });

export type StartUpload = (type: string) => Promise<{ path: string; url: string } | { error: string }>;

/** Makes a file smaller if asked to, then sends it. The state it reports last is the outcome. */
export async function upload(chosen: File, { megabytes, shrink, start }: { megabytes: number; shrink?: boolean; start: StartUpload }, report: (state: UploadState) => void) {
  let file = chosen;
  if (shrink && chosen.type.startsWith("video/")) {
    const ready = await prepareVideo(chosen, megabytes, (percent) => report({ step: "shrinking", percent }));
    if (typeof ready === "string") return report({ step: "error", text: ready });
    file = ready;
  } else if (shrink) file = await shrinkImage(chosen);
  if (file.size > megabytes * 1024 * 1024) return report({ step: "error", text: `That file is over ${megabytes} MB. Choose a smaller one.` });
  report({ step: "sending", percent: 0 });
  try {
    const place = await start(file.type);
    if ("error" in place) return report({ step: "error", text: place.error });
    await send(place.url, file, (percent) => report({ step: "sending", percent }));
    report({ step: "done", path: place.path, name: chosen.name });
  } catch {
    report({ step: "error", text: "The upload stopped. Check your connection and choose the file again." });
  }
}

/** What to tell the person while a file is on its way. */
export function uploadText(state: UploadState) {
  if (state.step === "shrinking") return `Making the video smaller, ${state.percent}%. Keep this page open.`;
  if (state.step === "sending") return `Uploading, ${state.percent}%`;
  if (state.step === "done") return `${state.name} is ready`;
  return state.step === "error" ? state.text : "";
}

export const fileInputStyle = "block w-full rounded-2xl border border-dashed border-muted p-3 file:mr-3 file:min-h-11 file:rounded-2xl file:border-0 file:bg-wash file:px-4 file:font-semibold file:text-plum";

export function UploadField({ label, hint, accept, megabytes, start }: {
  label: string; hint: string; accept: string; megabytes: number; start: StartUpload;
}) {
  const id = useId();
  // After an error elsewhere in the form, keep the file so nobody pays to upload it twice.
  const [path, name] = [useSentValue("storage_path"), useSentValue("storage_name")];
  const [state, setState] = useState<UploadState>(path ? { step: "done", path, name } : { step: "idle" });

  const choose = (chosen: File | undefined) => chosen && upload(chosen, { megabytes, start }, setState);

  // On a slow phone a file can be chosen before this code has loaded. Pick it up then.
  const input = useRef<HTMLInputElement>(null);
  const early = useRef(() => choose(input.current?.files?.[0]));
  useEffect(() => { void early.current(); }, []);

  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block font-semibold">{label}</label>
      <p id={`${id}-hint`} className="mb-1.5 text-sm text-muted">{hint}</p>
      <input ref={input} id={id} type="file" accept={accept} aria-describedby={`${id}-hint ${id}-status`}
        disabled={state.step === "sending"} onChange={(e) => choose(e.target.files?.[0])} className={fileInputStyle} />
      <p id={`${id}-status`} role="status" className={`mt-1.5 font-semibold ${state.step === "error" ? "text-bad" : "text-good"}`}>{uploadText(state)}</p>
      <input type="hidden" name="storage_path" value={state.step === "done" ? state.path : ""} />
      <input type="hidden" name="storage_name" value={state.step === "done" ? state.name : ""} />
    </div>
  );
}
