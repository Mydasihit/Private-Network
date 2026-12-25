"use client";

import { useEffect, useState } from "react";
import { buttonStyles } from "@/components/ui";

type FileState = { step: "waiting" } | { step: "loading" } | { step: "ready"; file: File } | { step: "failed" };

/**
 * The person shares it themselves from their phone's own share menu. WhatsApp may drop the words when a
 * file is shared, so the words are always copied separately. Every step also works without the share menu.
 */
export function ShareSteps({ text, fileUrl, video }: { text: string; fileUrl: string; video: boolean }) {
  const [copied, setCopied] = useState<"" | "yes" | "failed">("");
  const [file, setFile] = useState<FileState>({ step: "waiting" });
  const [note, setNote] = useState("");
  const word = video ? "video" : "image";

  async function load() {
    setFile({ step: "loading" });
    try {
      const response = await fetch(fileUrl);
      if (!response.ok) throw new Error(String(response.status));
      const blob = await response.blob();
      const extension = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "video/mp4": "mp4" }[blob.type] ?? "jpg";
      setFile({ step: "ready", file: new File([blob], `campaign.${extension}`, { type: blob.type }) });
    } catch {
      setFile({ step: "failed" });
    }
  }
  // Phones only open the share menu right after a tap, so an image is fetched first. A video waits, to save data.
  useEffect(() => {
    if (video) return;
    const timer = setTimeout(load, 0);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per file
  }, [fileUrl, video]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied("yes");
    } catch {
      setCopied("failed");
    }
  }

  function download(ready: File) {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(ready);
    link.download = ready.name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
    setNote(`Saved to your phone. Open WhatsApp, add a Status, choose the ${word} and paste the words.`);
  }

  async function share(ready: File) {
    const data = { files: [ready], text };
    if (!navigator.canShare?.(data)) return download(ready);
    try {
      await navigator.share(data);
      setNote("Choose My status in WhatsApp. If the words are missing, paste them.");
    } catch (error) {
      if ((error as Error).name !== "AbortError") download(ready);
    }
  }

  const number = "grid size-8 shrink-0 place-items-center rounded-full bg-indigo font-bold text-white";
  return (
    <ol className="space-y-6">
      <li className="flex gap-4">
        <span className={number} aria-hidden>1</span>
        <div className="min-w-0 flex-1 space-y-3">
          <p className="font-bold">Copy the words</p>
          <p className="rounded-lg bg-wash p-3 break-words whitespace-pre-line select-all">{text}</p>
          <button type="button" onClick={copy} className={buttonStyles.secondary}>{copied === "yes" ? "Copied" : "Copy words and link"}</button>
          {copied === "failed" && <p role="alert">Your phone blocked copying. Press and hold the words to copy them.</p>}
        </div>
      </li>
      <li className="flex gap-4">
        <span className={number} aria-hidden>2</span>
        <div className="min-w-0 flex-1 space-y-3">
          <p className="font-bold">Post the {word} to your Status</p>
          <p className="text-muted">Pick WhatsApp, then My status. Paste the words as the caption and keep the link in.</p>
          <div className="flex flex-wrap gap-3">
            {file.step === "ready" ? (
              <>
                <button type="button" onClick={() => share(file.file)} className={buttonStyles.primary}>Share {word}</button>
                <button type="button" onClick={() => download(file.file)} className={buttonStyles.secondary}>Save {word}</button>
              </>
            ) : (
              <button type="button" onClick={load} disabled={file.step === "loading"} className={buttonStyles.primary}>
                {file.step === "loading" ? "Getting it ready…" : `Get the ${word}`}
              </button>
            )}
          </div>
          {file.step === "failed" && <p role="alert" className="font-semibold text-bad">The {word} did not load. Check your connection and try again.</p>}
          {note && <p role="status">{note}</p>}
        </div>
      </li>
    </ol>
  );
}
