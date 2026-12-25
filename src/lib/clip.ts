/** Cuts a piece out of a song and packs it as a WAV: large for its length, but every browser can play it. */

export const CLIP_SECONDS = 30;
/** Samples per second. Enough to recognise a song, half of what a CD has. */
export const CLIP_RATE = 22_050;
/** Longer files would fill the memory of a phone while they are being read. */
export const MAX_SONG_BYTES = 40_000_000;

/** One channel, starting at `from` seconds. The ends fade, or they would click. */
export function cut(channels: Float32Array[], from: number, rate = CLIP_RATE): Int16Array<ArrayBuffer> {
  const total = channels[0]?.length ?? 0;
  const start = Math.min(total, Math.max(0, Math.round(from * rate)));
  const length = Math.min(total - start, CLIP_SECONDS * rate);
  const fade = Math.min(length / 2, rate / 20);
  return Int16Array.from({ length }, (_, i) => {
    const sum = channels.reduce((all, channel) => all + channel[start + i]!, 0) / channels.length;
    const volume = Math.min(1, i / fade, (length - 1 - i) / fade);
    return Math.round(Math.min(1, Math.max(-1, sum)) * volume * 32_767);
  });
}

export function wav(samples: Int16Array, rate = CLIP_RATE): Blob {
  const view = new DataView(new ArrayBuffer(44 + samples.length * 2));
  const text = (at: number, word: string) => [...word].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  text(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  text(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // Not compressed.
  view.setUint16(22, 1, true); // One channel.
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, "data");
  view.setUint32(40, samples.length * 2, true);
  samples.forEach((sample, i) => view.setInt16(44 + i * 2, sample, true));
  return new Blob([view.buffer], { type: "audio/wav" });
}

/** 75 becomes 1:15. */
export const minutes = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
