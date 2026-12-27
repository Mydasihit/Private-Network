"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import { Avatar, buttonStyles } from "@/components/ui";
import { send } from "@/components/upload-field";
import { createPhotoUpload, savePhoto } from "./actions";

/** A small square cut from the middle, about 40 KB. Drawing it again also drops the place and phone details stored in a photo. */
async function square(file: File) {
  const image = await createImageBitmap(file);
  const side = Math.min(image.width, image.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = Math.min(side, 480);
  const context = canvas.getContext("2d")!;
  context.fillStyle = "#fff"; // JPEG has no transparency
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, canvas.width, canvas.height);
  image.close();
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.85));
  if (!blob) throw new Error("Could not draw the photo");
  return new File([blob], "photo.jpg", { type: "image/jpeg" });
}

export function PhotoField({ name, photo }: { name: string; photo: string | null }) {
  const id = useId();
  const [error, setError] = useState("");
  const [busy, start] = useTransition();

  const choose = (field: HTMLInputElement) => start(async () => {
    const chosen = field.files?.[0];
    if (!chosen) return;
    setError("");
    try {
      const file = await square(chosen).catch(() => null);
      if (!file) return setError("We could not read that photo. Choose a JPG, PNG or WebP image.");
      const upload = await createPhotoUpload();
      if ("error" in upload) return setError(upload.error);
      await send(upload.url, file, () => {});
      setError((await savePhoto(upload.path)).error ?? "");
    } catch {
      setError("The upload stopped. Check your connection and choose the photo again.");
    } finally {
      field.value = ""; // So the same photo can be chosen again.
    }
  });
  // On a slow phone a photo can be chosen before this code has loaded. Pick it up then.
  const input = useRef<HTMLInputElement>(null);
  const early = useRef(() => { if (input.current?.files?.length) choose(input.current); });
  useEffect(() => early.current(), []);

  const remove = () => start(async () => setError((await savePhoto(null)).error ?? ""));

  return (
    <section className="flex items-center gap-4">
      <Avatar name={name} photo={photo} className="size-20 text-2xl" />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2">
          <input ref={input} id={id} type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={(e) => choose(e.target)} aria-describedby={`${id}-hint ${id}-error`} className="peer sr-only" />
          <label htmlFor={id} className={`${buttonStyles.secondary} cursor-pointer peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-orchid`}>
            {busy ? "Please wait…" : photo ? "Change photo" : "Add a photo"}
          </label>
          {photo && !busy && <button type="button" onClick={remove} className="min-h-11 px-3 font-semibold text-plum underline">Remove</button>}
        </div>
        <p id={`${id}-hint`} className="mt-1.5 text-sm text-muted">Only you and our team see it.</p>
        <p id={`${id}-error`} role="alert" className="font-semibold text-bad">{error}</p>
      </div>
    </section>
  );
}
