import {
  ALL_FORMATS, BlobSource, BufferTarget, Conversion, Input, Mp4OutputFormat, Output, Quality,
} from "mediabunny";

const LONG_SIDE = 1280;
const BEST = 2_000_000; // bits a second, about 15 MB a minute
const WORST = 600_000; // below this, a video of this size looks bad
const AUDIO = 128_000;

export class TooLong extends Error {}

/**
 * Makes a video smaller on the person's own device: at most 1280 pixels tall and 30 frames a second, as H.264 in MP4,
 * which every phone and WhatsApp can play. Sound is kept as it is where possible. Place and device details are dropped.
 * Throws when this browser cannot do it.
 */
export async function shrinkVideo(file: File, megabytes: number, progress: (percent: number) => void): Promise<File> {
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  try {
    const [video, audio] = await Promise.all([input.getPrimaryVideoTrack(), input.getPrimaryAudioTrack()]);
    if (!video) throw new Error("No video in the file");
    const [duration, width, height, { averagePacketRate }, codec, sound] = await Promise.all([
      input.computeDuration(), video.getDisplayWidth(), video.getDisplayHeight(), video.computePacketStats(100),
      audio?.getCodec(), audio?.computePacketStats(200),
    ]);
    // Phones record AAC, which goes over untouched. Not every browser can write AAC, so it is only made when it has to be.
    const keepSound = codec === "aac";
    // Aim a little under the limit, because encoders overshoot.
    const room = (megabytes * 1024 * 1024 * 8 * 0.85) / duration - (keepSound ? sound!.averageBitrate : audio ? AUDIO : 0);
    if (room < WORST) throw new TooLong();
    const scale = Math.min(1, LONG_SIDE / Math.max(width, height));
    const even = (side: number) => Math.max(2, Math.round((side * scale) / 2) * 2); // H.264 needs even sides

    const target = new BufferTarget();
    const conversion = await Conversion.init({
      input, tracks: "primary", showWarnings: false, tags: {},
      // Starts playing before the whole file has arrived.
      output: new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target }),
      video: {
        codec: "avc", width: even(width), height: even(height), fit: "fill", forceTranscode: true, allowTransformationMetadata: false,
        frameRate: averagePacketRate > 31 ? 30 : undefined, quality: new Quality({ bitrate: Math.min(BEST, room) }),
      },
      audio: keepSound ? {} : { codec: "aac", quality: new Quality({ bitrate: AUDIO }) },
      copy: { shiftTolerance: Infinity },
    });
    // Never drop the sound quietly.
    if (!conversion.isValid || conversion.utilizedTracks.length < (audio ? 2 : 1)) throw new Error("This browser cannot convert the video");
    conversion.onProgress = (done) => progress(Math.round(done * 100));
    await conversion.execute();
    return new File([target.buffer!], file.name.replace(/\.\w+$/, "") + ".mp4", { type: "video/mp4" });
  } finally {
    input.dispose();
  }
}
