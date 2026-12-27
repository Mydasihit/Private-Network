"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useSentValue } from "./form";

type State = { step: "idle" } | { step: "sending"; percent: number } | { step: "done"; path: string; name: string } | { step: "error"; text: string };

/** Phone photos are far larger than a Status shows. Shrinking them first saves data for everyone who sees them. */
async function shrink(file: File) {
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

export function UploadField({ label, hint, accept, megabytes, optional, shrinkImages, start }: {
  label: string; hint: string; accept: string; megabytes: number; optional?: boolean; shrinkImages?: boolean; start: StartUpload;
}) {
  const id = useId();
  // After an error elsewhere in the form, keep the file so nobody pays to upload it twice.
  const [path, name] = [useSentValue("storage_path"), useSentValue("storage_name")];
  const [state, setState] = useState<State>(path ? { step: "done", path, name } : { step: "idle" });

  async function choose(chosen: File | undefined) {
    if (!chosen) return;
    const file = shrinkImages ? await shrink(chosen) : chosen;
    if (file.size > megabytes * 1024 * 1024) return setState({ step: "error", text: `That file is over ${megabytes} MB. Choose a smaller one.` });
    setState({ step: "sending", percent: 0 });
    try {
      const upload = await start(file.type);
      if ("error" in upload) return setState({ step: "error", text: upload.error });
      await send(upload.url, file, (percent) => setState({ step: "sending", percent }));
      setState({ step: "done", path: upload.path, name: chosen.name });
    } catch {
      setState({ step: "error", text: "The upload stopped. Check your connection and choose the file again." });
    }
  }

  // On a slow phone a file can be chosen before this code has loaded. Pick it up then.
  const input = useRef<HTMLInputElement>(null);
  const early = useRef(() => choose(input.current?.files?.[0]));
  useEffect(() => { void early.current(); }, []);

  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block font-semibold">{label}{optional && <span className="font-normal text-muted"> (optional)</span>}</label>
      <p id={`${id}-hint`} className="mb-1.5 text-sm text-muted">{hint}</p>
      <input ref={input} id={id} type="file" accept={accept} aria-describedby={`${id}-hint ${id}-status`}
        disabled={state.step === "sending"} onChange={(e) => choose(e.target.files?.[0])}
        className="block w-full rounded-2xl border border-dashed border-muted p-3 file:mr-3 file:min-h-11 file:rounded-2xl file:border-0 file:bg-wash file:px-4 file:font-semibold file:text-plum" />
      <p id={`${id}-status`} role="status" className={`mt-1.5 font-semibold ${state.step === "error" ? "text-bad" : "text-good"}`}>
        {state.step === "sending" && `Uploading, ${state.percent}%`}
        {state.step === "done" && `${state.name} is ready`}
        {state.step === "error" && state.text}
      </p>
      <input type="hidden" name="storage_path" value={state.step === "done" ? state.path : ""} />
      <input type="hidden" name="storage_name" value={state.step === "done" ? state.name : ""} />
    </div>
  );
}
