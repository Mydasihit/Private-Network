"use client";

import { useId, useState } from "react";
import { useSentValue } from "@/components/form";
import { createUpload } from "./actions";

const LIMIT = 16 * 1024 * 1024;
type State = { step: "idle" } | { step: "sending"; percent: number } | { step: "done"; path: string; name: string } | { step: "error"; text: string };

const send = (url: string, file: File, progress: (percent: number) => void) =>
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

export function UploadField({ hasFile }: { hasFile: boolean }) {
  const id = useId();
  // After an error elsewhere in the form, keep the file so nobody pays to upload it twice.
  const [path, name] = [useSentValue("storage_path"), useSentValue("storage_name")];
  const [state, setState] = useState<State>(path ? { step: "done", path, name } : { step: "idle" });

  async function choose(file: File | undefined) {
    if (!file) return;
    if (file.size > LIMIT) return setState({ step: "error", text: "That file is over 16 MB. Choose a smaller one." });
    setState({ step: "sending", percent: 0 });
    try {
      const upload = await createUpload(file.type);
      if ("error" in upload) return setState({ step: "error", text: upload.error });
      await send(upload.url, file, (percent) => setState({ step: "sending", percent }));
      setState({ step: "done", path: upload.path, name: file.name });
    } catch {
      setState({ step: "error", text: "The upload stopped. Check your connection and choose the file again." });
    }
  }

  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block font-semibold">{hasFile ? "Replace the image or video" : "Image or video"}{hasFile && <span className="font-normal text-muted"> (optional)</span>}</label>
      <p id={`${id}-hint`} className="mb-1.5 text-sm text-muted">JPG, PNG, WebP or MP4, up to 16 MB. Upright fits a Status best.</p>
      <input id={id} type="file" accept="image/jpeg,image/png,image/webp,video/mp4" aria-describedby={`${id}-hint ${id}-status`}
        disabled={state.step === "sending"} onChange={(e) => choose(e.target.files?.[0])}
        className="block w-full rounded-lg border border-dashed border-muted p-3 file:mr-3 file:min-h-11 file:rounded-lg file:border-0 file:bg-wash file:px-4 file:font-semibold file:text-indigo" />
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
