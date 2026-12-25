import { describe, expect, it } from "vitest";
import { CLIP_RATE, CLIP_SECONDS, cut, minutes, wav } from "./clip";

const loud = (seconds: number, value = 0.5) => new Float32Array(seconds * 100).fill(value);

describe("a sound clip", () => {
  it("is thirty seconds at most, from where you want", () => {
    const song = new Float32Array(100 * 100).map((_, i) => i / 10_000);
    const clip = cut([song], 40, 100);
    expect(clip).toHaveLength(CLIP_SECONDS * 100);
    expect(clip[1000]! / 32_767).toBeCloseTo(0.5, 3);
    expect(cut([song], 90, 100)).toHaveLength(1000);
    expect(cut([song], -5, 100)).toHaveLength(3000);
    expect(cut([song], 500, 100)).toHaveLength(0);
    expect(cut([], 0)).toHaveLength(0);
  });

  it("mixes the channels, fades both ends and never goes out of range", () => {
    const clip = cut([loud(2, 1), loud(2, 0)], 0, 100);
    expect(clip[0]).toBe(0);
    expect(clip.at(-1)).toBe(0);
    expect(clip[100]).toBe(Math.round(32_767 / 2));
    expect(clip[1]).toBeLessThan(clip[4]!);
    expect(cut([loud(1, 3)], 0, 100)[50]).toBe(32_767);
    expect(cut([loud(1, -3)], 0, 100)[50]).toBe(-32_767);
  });

  it("is packed as a WAV", async () => {
    const blob = wav(new Int16Array([1, -2, 300]));
    expect(blob.type).toBe("audio/wav");
    const bytes = await blob.arrayBuffer();
    const view = new DataView(bytes);
    const text = (at: number, length: number) => new TextDecoder().decode(bytes.slice(at, at + length));
    expect([text(0, 4), text(8, 8), text(36, 4)]).toEqual(["RIFF", "WAVEfmt ", "data"]);
    expect([4, 16, 24, 28, 40].map((at) => view.getUint32(at, true))).toEqual([42, 16, CLIP_RATE, CLIP_RATE * 2, 6]);
    expect([20, 22, 32, 34].map((at) => view.getUint16(at, true))).toEqual([1, 1, 2, 16]);
    expect([44, 46, 48].map((at) => view.getInt16(at, true))).toEqual([1, -2, 300]);
    expect(bytes.byteLength).toBe(50);
  });

  it("shows its time in minutes", () => {
    expect([0, 9.9, 75, 600].map(minutes)).toEqual(["0:00", "0:09", "1:15", "10:00"]);
  });
});
